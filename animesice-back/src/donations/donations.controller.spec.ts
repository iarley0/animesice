import { createHash } from 'node:crypto';
import { DonationsController } from './donations.controller';

describe('DonationsController', () => {
  const service = {
    getPublicConfig: jest.fn(),
    getModalData: jest.fn(),
    getOverview: jest.fn(),
    applySnooze: jest.fn(),
    createCheckout: jest.fn(),
    getTransactionStatus: jest.fn(),
    handleWebhook: jest.fn(),
    getAdminSummary: jest.fn(),
    getAdminConfig: jest.fn(),
    updateAdminConfig: jest.fn(),
    listAdminDonations: jest.fn(),
    moderateDonation: jest.fn(),
  };
  const controller = new DonationsController(
    service as unknown as import('./donations.service').DonationsService,
  );
  beforeEach(() => jest.clearAllMocks());

  it('delegates config, overview, transaction and checkout for the authenticated user', async () => {
    const req = { user: { id: 'u1' } };
    await controller.getConfig();
    await controller.modal(req as never);
    await controller.overview(req as never);
    await controller.checkout(req as never, { amountCents: 500 } as never);
    await controller.tx(req as never, 'tx-1');
    expect(service.getPublicConfig).toHaveBeenCalled();
    expect(service.getModalData).toHaveBeenCalledWith('u1', 'user:u1');
    expect(service.getOverview).toHaveBeenCalledWith('u1');
    expect(service.createCheckout).toHaveBeenCalledWith('u1', {
      amountCents: 500,
    });
    expect(service.getTransactionStatus).toHaveBeenCalledWith('u1', 'tx-1');
  });

  it('uses existing anonymous cookie consistently for modal and snooze', async () => {
    const req = {
      cookies: { animesice_dsnooze: 'stable-cookie' },
      ip: '192.0.2.1',
    };
    const res = { cookie: jest.fn() };
    await controller.modal(req as never);
    await controller.snooze(req as never, res as never);
    expect(service.getModalData).toHaveBeenCalledWith(
      undefined,
      'stable-cookie',
    );
    expect(service.applySnooze).toHaveBeenCalledWith('stable-cookie');
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('uses user identity for snooze instead of cookie or IP', async () => {
    const req = {
      user: { id: 'u42' },
      cookies: { animesice_dsnooze: 'ignored' },
      ip: '192.0.2.1',
    };
    await controller.modal(req as never);
    await controller.snooze(req as never, { cookie: jest.fn() } as never);
    expect(service.getModalData).toHaveBeenCalledWith('u42', 'user:u42');
    expect(service.applySnooze).toHaveBeenCalledWith('user:u42');
  });

  it('sets an anonymous snooze cookie and uses a stable IP fallback hash', async () => {
    const req = { cookies: {}, ip: '203.0.113.7' };
    const res = { cookie: jest.fn() };
    await controller.snooze(req as never, res as never);
    const expected = createHash('sha256').update('203.0.113.7').digest('hex');
    expect(res.cookie).toHaveBeenCalledWith(
      'animesice_dsnooze',
      expected,
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 30 * 86400000,
      }),
    );
    expect(service.applySnooze).toHaveBeenCalledWith(expected);
  });

  it('delegates webhook secret and body without normalization', async () => {
    const body = { reference: 'ref', event: 'payment.reversed' };
    await controller.webhook('secret', body);
    expect(service.handleWebhook).toHaveBeenCalledWith('secret', body);
  });

  it('delegates admin summary, config, list and moderation', async () => {
    const config = { minAmountCents: 600 };
    const query = { page: 2, search: 'person' };
    const moderation = { nameHidden: true };
    await controller.summary();
    await controller.adminConfig();
    await controller.updateConfig(config);
    await controller.list(query);
    await controller.moderate('d1', moderation);
    expect(service.getAdminSummary).toHaveBeenCalled();
    expect(service.getAdminConfig).toHaveBeenCalled();
    expect(service.updateAdminConfig).toHaveBeenCalledWith(config);
    expect(service.listAdminDonations).toHaveBeenCalledWith(query);
    expect(service.moderateDonation).toHaveBeenCalledWith('d1', moderation);
  });
});

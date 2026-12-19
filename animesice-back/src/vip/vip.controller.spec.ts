import { VipOrderStatus } from '@prisma/client';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import {
  AdminGrantVipDto,
  AdminRevokeVipDto,
  CreateVipCheckoutDto,
  ListAdminVipOrdersQueryDto,
  ListAdminVipSubscribersQueryDto,
  UpdateVipConfigDto,
  UpdateVipCosmeticsDto,
  UpdateVipPackageDto,
} from './dto/vip.dto';
import { VipController } from './vip.controller';
import { VipService } from './vip.service';

describe('VipController', () => {
  const mockVipService = {
    getAdblockPublicConfig: jest.fn(),
    getPublicData: jest.fn(),
    createCheckout: jest.fn(),
    getOrderStatus: jest.fn(),
    updateCosmetics: jest.fn(),
    handleWebhook: jest.fn(),
    getAdminSummary: jest.fn(),
    updateAdminConfig: jest.fn(),
    updatePackage: jest.fn(),
    listAdminOrders: jest.fn(),
    listAdminSubscribers: jest.fn(),
    grantVip: jest.fn(),
    revokeVip: jest.fn(),
  };

  let controller: VipController;

  const authedReq = (id = 'user-1'): AuthenticatedRequest =>
    ({ user: { id } }) as unknown as AuthenticatedRequest;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new VipController(mockVipService as unknown as VipService);
  });

  it('getAdblockConfig delegates to getAdblockPublicConfig', async () => {
    const expected = { mode: 'soft', countdownSeconds: 8 };
    mockVipService.getAdblockPublicConfig.mockResolvedValue(expected);

    await expect(controller.getAdblockConfig()).resolves.toBe(expected);
    expect(mockVipService.getAdblockPublicConfig).toHaveBeenCalledWith();
  });

  it('getPublicData passes the authenticated user id when present', async () => {
    const expected = { plans: [] };
    mockVipService.getPublicData.mockResolvedValue(expected);

    await expect(controller.getPublicData(authedReq('user-9'))).resolves.toBe(
      expected,
    );
    expect(mockVipService.getPublicData).toHaveBeenCalledWith('user-9');
  });

  it('getPublicData passes undefined for guests (no user on the request)', async () => {
    mockVipService.getPublicData.mockResolvedValue({ plans: [] });

    await controller.getPublicData({});
    expect(mockVipService.getPublicData).toHaveBeenCalledWith(undefined);

    await controller.getPublicData({ user: undefined });
    expect(mockVipService.getPublicData).toHaveBeenLastCalledWith(undefined);
  });

  it('createCheckout delegates with the authenticated user id and dto', async () => {
    const dto: CreateVipCheckoutDto = {
      packageCode: 'basic-30d',
      idempotencyKey: 'key-1',
    };
    const expected = { id: 'order-1', checkoutUrl: 'https://pay.example/1' };
    mockVipService.createCheckout.mockResolvedValue(expected);

    await expect(controller.createCheckout(authedReq(), dto)).resolves.toBe(
      expected,
    );
    expect(mockVipService.createCheckout).toHaveBeenCalledWith('user-1', dto);
  });

  it('getOrderStatus delegates with the authenticated user id and order id', async () => {
    const expected = { id: 'order-1', status: 'PENDING' };
    mockVipService.getOrderStatus.mockResolvedValue(expected);

    await expect(
      controller.getOrderStatus(authedReq('user-2'), 'order-1'),
    ).resolves.toBe(expected);
    expect(mockVipService.getOrderStatus).toHaveBeenCalledWith(
      'user-2',
      'order-1',
    );
  });

  it('updateCosmetics delegates with the authenticated user id and dto', async () => {
    const dto = { vipNameStyle: 'aurora' } as UpdateVipCosmeticsDto;
    const expected = { isVip: true, vipNameStyle: 'aurora' };
    mockVipService.updateCosmetics.mockResolvedValue(expected);

    await expect(controller.updateCosmetics(authedReq(), dto)).resolves.toBe(
      expected,
    );
    expect(mockVipService.updateCosmetics).toHaveBeenCalledWith('user-1', dto);
  });

  it('webhook forwards the secret header and body to handleWebhook', async () => {
    const body = { reference: 'lp-ref-1', event: 'payment.paid' };
    mockVipService.handleWebhook.mockResolvedValue({ ok: true });

    await expect(controller.webhook('s3cret', body)).resolves.toEqual({
      ok: true,
    });
    expect(mockVipService.handleWebhook).toHaveBeenCalledWith('s3cret', body);

    await controller.webhook(undefined, body);
    expect(mockVipService.handleWebhook).toHaveBeenLastCalledWith(
      undefined,
      body,
    );
  });

  it('getAdminSummary delegates without arguments', async () => {
    const expected = { totals: { paidOrdersCount: 3 } };
    mockVipService.getAdminSummary.mockResolvedValue(expected);

    await expect(controller.getAdminSummary()).resolves.toBe(expected);
    expect(mockVipService.getAdminSummary).toHaveBeenCalledWith();
  });

  it('updateAdminConfig delegates with the dto', async () => {
    const dto = { adblockMode: 'hard' } as UpdateVipConfigDto;
    mockVipService.updateAdminConfig.mockResolvedValue({});

    await controller.updateAdminConfig(dto);
    expect(mockVipService.updateAdminConfig).toHaveBeenCalledWith(dto);
  });

  it('updatePackage delegates with the package id and dto', async () => {
    const dto = { label: 'Novo rótulo' } as UpdateVipPackageDto;
    mockVipService.updatePackage.mockResolvedValue({ id: 'pkg-1' });

    await controller.updatePackage('pkg-1', dto);
    expect(mockVipService.updatePackage).toHaveBeenCalledWith('pkg-1', dto);
  });

  it('listAdminOrders delegates with the query', async () => {
    const query = {
      page: 2,
      limit: 10,
      status: VipOrderStatus.PAID,
      search: 'ana',
    } as ListAdminVipOrdersQueryDto;
    mockVipService.listAdminOrders.mockResolvedValue({ data: [], meta: {} });

    await controller.listAdminOrders(query);
    expect(mockVipService.listAdminOrders).toHaveBeenCalledWith(query);
  });

  it('listAdminSubscribers delegates with the query', async () => {
    const query = {
      page: 1,
      limit: 20,
      filter: 'expired',
      search: 'bob',
    } as ListAdminVipSubscribersQueryDto;
    mockVipService.listAdminSubscribers.mockResolvedValue({
      data: [],
      meta: {},
    });

    await controller.listAdminSubscribers(query);
    expect(mockVipService.listAdminSubscribers).toHaveBeenCalledWith(query);
  });

  it('grantVip delegates with the dto', async () => {
    const dto = {
      userIdentifier: 'ana@example.com',
      days: 30,
    } as AdminGrantVipDto;
    mockVipService.grantVip.mockResolvedValue({ id: 'user-1' });

    await controller.grantVip(dto);
    expect(mockVipService.grantVip).toHaveBeenCalledWith(dto);
  });

  it('revokeVip delegates with the dto', async () => {
    const dto = { userId: 'user-1', reason: 'refund' } as AdminRevokeVipDto;
    mockVipService.revokeVip.mockResolvedValue({ id: 'user-1' });

    await controller.revokeVip(dto);
    expect(mockVipService.revokeVip).toHaveBeenCalledWith(dto);
  });
});

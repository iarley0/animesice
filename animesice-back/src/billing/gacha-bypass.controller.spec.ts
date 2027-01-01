import { NotFoundException } from '@nestjs/common';
import { GachaBypassController } from '@/billing/gacha-bypass.controller';

function makeMocks() {
  return {
    gacha: {
      status: jest.fn(),
      unlockClaim: jest.fn(),
    },
    livepix: {
      createBypassCharge: jest.fn(),
      isPaid: jest.fn(),
    },
    prisma: {
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
      user: { findUnique: jest.fn() },
      gachaBypass: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    },
    config: {
      get: jest.fn().mockReturnValue('http://localhost:3000'),
    },
    gachaConfig: { bypassPriceCents: 299, bypassTtlMs: 1_800_000 },
  };
}

const req = (userId: string) => ({ user: { id: userId } }) as never;

describe('GachaBypassController', () => {
  let controller: GachaBypassController;
  let m: ReturnType<typeof makeMocks>;

  beforeEach(() => {
    m = makeMocks();
    controller = new GachaBypassController(
      m.gacha as never,
      m.livepix as never,
      m.prisma as never,
      m.config as never,
      m.gachaConfig as never,
    );
    jest.clearAllMocks();
    m.prisma.$transaction.mockImplementation(
      (callback: (tx: typeof m.prisma) => unknown) => callback(m.prisma),
    );
    m.prisma.gachaBypass.updateMany.mockResolvedValue({ count: 1 });
    m.config.get.mockReturnValue('http://localhost:3000');
    m.prisma.user.findUnique.mockResolvedValue({
      userName: 'u',
      name: 'U',
    });
  });

  describe('create', () => {
    it('retorna alreadyUnlocked sem lock', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: true });

      await expect(controller.create(req('u1'))).resolves.toEqual({
        alreadyUnlocked: true,
      });
      expect(m.livepix.createBypassCharge).not.toHaveBeenCalled();
    });

    it('cria intenção LivePix quando em lock', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: false });
      m.prisma.gachaBypass.findFirst.mockResolvedValue(null);
      m.livepix.createBypassCharge.mockResolvedValue({
        reference: 'ref1',
        checkoutUrl: 'https://checkout.livepix.gg/ref1',
      });

      const result = await controller.create(req('u1'));

      expect(result).toEqual({
        reference: 'ref1',
        checkoutUrl: 'https://checkout.livepix.gg/ref1',
        amountCents: 299,
      });
      expect(m.livepix.createBypassCharge).toHaveBeenCalledWith(
        'u',
        299,
        'http://localhost:3000/gacha?bypass=pending',
      );
      expect(m.prisma.gachaBypass.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ reference: 'ref1' }),
        }),
      );
    });

    it('preserva o preço enviado ao LivePix se a configuração mudar durante a chamada', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: false });
      m.prisma.gachaBypass.findFirst.mockResolvedValue(null);
      m.livepix.createBypassCharge.mockImplementationOnce(() => {
        m.gachaConfig.bypassPriceCents = 399;
        return Promise.resolve({
          reference: 'ref1',
          checkoutUrl: 'https://checkout.livepix.gg/ref1',
        });
      });

      await expect(controller.create(req('u1'))).resolves.toMatchObject({
        amountCents: 299,
      });
      expect(m.prisma.gachaBypass.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ amount: 299 }),
        }),
      );
    });

    it('intenção paga-não-reconciliada libera direto sem nova cobrança', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: false });
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'old',
        amount: 299,
      });
      m.livepix.isPaid.mockResolvedValue(true);

      await expect(controller.create(req('u1'))).resolves.toEqual({
        unlocked: true,
      });
      expect(m.livepix.createBypassCharge).not.toHaveBeenCalled();
      expect(m.prisma.gachaBypass.updateMany).toHaveBeenCalledWith({
        where: { reference: 'old', userId: 'u1', status: 'PENDING' },
        data: { status: 'PAID', paidAt: expect.any(Date) },
      });
      expect(m.gacha.unlockClaim).toHaveBeenCalledWith('u1', m.prisma);
    });

    it('reutiliza checkout pendente no mesmo preço', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: false });
      const pending = {
        reference: 'old',
        amount: 299,
        checkoutUrl: 'https://checkout.livepix.gg/old',
      };
      m.prisma.gachaBypass.findFirst.mockResolvedValue(pending);
      m.livepix.isPaid.mockResolvedValue(false);
      await expect(controller.create(req('u1'))).resolves.toEqual({
        reference: 'old',
        amountCents: 299,
        checkoutUrl: pending.checkoutUrl,
      });
      expect(m.livepix.createBypassCharge).not.toHaveBeenCalled();
    });

    it.each(['CREATING', 'PENDING'])(
      'não cobra de novo sem URL em %s',
      async (status) => {
        m.gacha.status.mockResolvedValue({ canClaim: false });
        m.prisma.gachaBypass.findFirst.mockResolvedValue({
          reference: 'old',
          amount: 299,
          status,
        });
        m.livepix.isPaid.mockResolvedValue(false);
        await expect(controller.create(req('u1'))).rejects.toThrow();
        expect(m.livepix.createBypassCharge).not.toHaveBeenCalled();
      },
    );

    it('remove reserva CREATING quando a chamada ao LivePix falha', async () => {
      m.gacha.status.mockResolvedValue({ canClaim: false });
      m.prisma.gachaBypass.findFirst.mockResolvedValue(null);
      m.livepix.createBypassCharge.mockRejectedValue(
        new Error('livepix timeout'),
      );

      await expect(controller.create(req('u1'))).rejects.toThrow(
        'livepix timeout',
      );
      expect(m.prisma.gachaBypass.deleteMany).toHaveBeenCalledWith({
        where: {
          reference: expect.stringMatching(/^creating:/),
          userId: 'u1',
          status: 'CREATING',
        },
      });
    });
  });

  describe('poll', () => {
    it('404 para referência de outro usuário', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue(null);

      await expect(controller.poll(req('u1'), 'ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('retorna PAID direto quando já liquidado', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PAID',
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'PAID',
      });
      expect(m.livepix.isPaid).not.toHaveBeenCalled();
    });

    it('retorna REVERSED direto sem consultar LivePix nem desbloquear', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'REVERSED',
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'REVERSED',
      });
      expect(m.livepix.isPaid).not.toHaveBeenCalled();
      expect(m.gacha.unlockClaim).not.toHaveBeenCalled();
    });

    it('retorna PENDING sem consultar LivePix quando status é CREATING', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'creating:123',
        userId: 'u1',
        amount: 299,
        status: 'CREATING',
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(controller.poll(req('u1'), 'creating:123')).resolves.toEqual(
        { status: 'PENDING' },
      );
      expect(m.livepix.isPaid).not.toHaveBeenCalled();
    });

    it('expirada sem pagamento retorna EXPIRED após checar LivePix', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'EXPIRED',
      });
      expect(m.livepix.isPaid).toHaveBeenCalledWith('r', 299);
    });

    it('reconcilia pagamento mesmo após expiração local', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
      });
      m.livepix.isPaid.mockResolvedValue(true);

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'PAID',
      });
      expect(m.gacha.unlockClaim).toHaveBeenCalledWith('u1', m.prisma);
    });

    it('pagamento confirmado liquida e libera claim', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 60_000),
      });
      m.livepix.isPaid.mockResolvedValue(true);

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'PAID',
      });
      expect(m.gacha.unlockClaim).toHaveBeenCalledWith('u1', m.prisma);
    });

    it('pendente segue PENDING sem liberar', async () => {
      m.prisma.gachaBypass.findFirst.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 60_000),
      });
      m.livepix.isPaid.mockResolvedValue(false);

      await expect(controller.poll(req('u1'), 'r')).resolves.toEqual({
        status: 'PENDING',
      });
      expect(m.gacha.unlockClaim).not.toHaveBeenCalled();
    });
  });

  describe('webhook', () => {
    it('confirma com HTTP 200', () => {
      expect(
        Reflect.getMetadata(
          '__httpCode__',
          GachaBypassController.prototype.webhook,
        ),
      ).toBe(200);
    });
    it('ignora sem reference', async () => {
      await expect(controller.webhook({})).resolves.toEqual({ ok: true });
      expect(m.prisma.gachaBypass.findUnique).not.toHaveBeenCalled();
    });

    it('ignora intenção inexistente ou não-PENDING (PAID, REVERSED, CREATING)', async () => {
      m.prisma.gachaBypass.findUnique.mockResolvedValue(null);
      await expect(
        controller.webhook({ resource: { reference: 'x' } }),
      ).resolves.toEqual({ ok: true });

      for (const status of ['PAID', 'REVERSED', 'CREATING']) {
        m.prisma.gachaBypass.findUnique.mockResolvedValue({ status });
        await expect(
          controller.webhook({ resource: { reference: 'x' } }),
        ).resolves.toEqual({ ok: true });
      }
      expect(m.livepix.isPaid).not.toHaveBeenCalled();
    });

    it('valida contra API antes de liberar (webhook é só gatilho)', async () => {
      m.prisma.gachaBypass.findUnique.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
      });
      m.livepix.isPaid.mockResolvedValue(true);

      await expect(
        controller.webhook({ resource: { reference: 'r' } }),
      ).resolves.toEqual({ ok: true });
      expect(m.livepix.isPaid).toHaveBeenCalledWith('r', 299);
      expect(m.gacha.unlockClaim).toHaveBeenCalledWith('u1', m.prisma);
    });

    it('não libera novamente quando outra liquidação já venceu', async () => {
      m.prisma.gachaBypass.findUnique.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
      });
      m.livepix.isPaid.mockResolvedValue(true);
      m.prisma.gachaBypass.updateMany.mockResolvedValue({ count: 0 });

      await controller.webhook({ resource: { reference: 'r' } });

      expect(m.gacha.unlockClaim).not.toHaveBeenCalled();
    });

    it('propaga falha no desbloqueio pela mesma transação', async () => {
      m.prisma.gachaBypass.findUnique.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
      });
      m.livepix.isPaid.mockResolvedValue(true);
      m.gacha.unlockClaim.mockRejectedValue(new Error('unlock failed'));

      await expect(
        controller.webhook({ resource: { reference: 'r' } }),
      ).rejects.toThrow('unlock failed');
      expect(m.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(m.gacha.unlockClaim).toHaveBeenCalledWith('u1', m.prisma);
    });

    it('trata payment.reversed cancelando PENDING e respondendo 200 ok', async () => {
      await expect(
        controller.webhook({
          event: 'payment.reversed',
          resource: { reference: 'r' },
        }),
      ).resolves.toEqual({ ok: true });
      expect(m.prisma.gachaBypass.updateMany).toHaveBeenCalledWith({
        where: { reference: 'r', status: 'PENDING' },
        data: { status: 'REVERSED' },
      });
      expect(m.gacha.unlockClaim).not.toHaveBeenCalled();
    });

    it('não libera quando API não confirma', async () => {
      m.prisma.gachaBypass.findUnique.mockResolvedValue({
        reference: 'r',
        userId: 'u1',
        amount: 299,
        status: 'PENDING',
      });
      m.livepix.isPaid.mockResolvedValue(false);

      await expect(
        controller.webhook({ resource: { reference: 'r' } }),
      ).resolves.toEqual({ ok: true });
      expect(m.gacha.unlockClaim).not.toHaveBeenCalled();
    });
  });
});

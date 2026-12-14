import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DiscordRoleSyncStatus, Prisma, VipOrderStatus } from '@prisma/client';
import { computeVipEntitlement } from './vip.entitlement';
import { VipService } from './vip.service';

const DAY_MS = 86_400_000;

describe('VipService & computeVipEntitlement', () => {
  const prisma = {
    vipPlan: { upsert: jest.fn(), findMany: jest.fn() },
    vipPackage: {
      upsert: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    vipOrder: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
    },
    siteSetting: { findUnique: jest.fn(), upsert: jest.fn() },
    user: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const paymentProvider = {
    providerName: 'livepix',
    isConfigured: jest.fn(),
    createCheckout: jest.fn(),
    isPaid: jest.fn(),
  };
  const configService = { get: jest.fn() };
  const discordService = {
    inviteUrl: 'https://discord.gg/jnwvQhtABa',
    isOAuthConfigured: jest.fn(),
    isBotConfigured: jest.fn(),
    syncUserRole: jest.fn(),
    getAdminHealth: jest.fn(),
  };
  const notifications = { create: jest.fn() };
  const mail = { send: jest.fn() };

  let service: VipService;

  const pkgRow = {
    id: 'pkg-1',
    planId: 'plan-1',
    code: 'basic-30d',
    label: 'Mensal (30 dias)',
    durationDays: 30,
    priceCents: 600,
    active: true,
    sort: 1,
    plan: {
      id: 'plan-1',
      slug: 'vip-basico',
      name: 'VIP Básico',
      tier: 'BASIC',
      active: true,
    },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.vipPlan.upsert.mockResolvedValue({
      id: 'plan-1',
      slug: 'vip-basico',
    });
    prisma.vipPackage.upsert.mockResolvedValue({});
    prisma.siteSetting.findUnique.mockResolvedValue(null);
    paymentProvider.isConfigured.mockReturnValue(true);
    discordService.syncUserRole.mockResolvedValue({
      status: DiscordRoleSyncStatus.SYNCED,
    });
    notifications.create.mockResolvedValue({});
    mail.send.mockResolvedValue(true);

    service = new VipService(
      prisma as unknown as import('@/prisma/prisma.service').PrismaService,
      paymentProvider,
      configService as unknown as import('@nestjs/config').ConfigService,
      discordService as unknown as import('@/discord/discord.service').DiscordService,
      notifications as unknown as import('@/notification/notification.service').NotificationService,
      mail as unknown as import('@/mail/mail.service').MailService,
    );
  });

  it('computes unified entitlement separating paid VIP, supporter VIP, and admin ad-free', () => {
    const now = Date.parse('2026-12-14T00:00:00Z');
    const paid = computeVipEntitlement(
      {
        role: 'USER',
        vipTier: 'BASIC',
        vipExpiresAt: new Date(now + 10 * DAY_MS),
        vipAccumulatedDays: 60,
        supporterVipUntil: null,
      },
      now,
    );
    expect(paid).toMatchObject({
      isVip: true,
      isSupporterVip: false,
      hasAdFree: true,
      vipTier: 'BASIC',
      vipMonths: 2,
      remainingVipDays: 10,
    });

    const supporterOnly = computeVipEntitlement(
      {
        role: 'USER',
        vipExpiresAt: null,
        supporterVipUntil: new Date(now + 2 * DAY_MS),
      },
      now,
    );
    expect(supporterOnly).toMatchObject({
      isVip: false,
      isSupporterVip: true,
      hasAdFree: true,
      vipTier: null,
    });

    const admin = computeVipEntitlement({ role: 'ADMIN' }, now);
    expect(admin).toMatchObject({ isVip: false, hasAdFree: true });
  });

  it('allows stacking multiple months up to 365 days and blocks exceeding 12 months', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(null);
    // User currently has 340 days remaining; +30 days = 370 > 365 -> should block
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      vipExpiresAt: new Date(Date.now() + 340 * DAY_MS),
    });

    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'key-1',
      }),
    ).rejects.toThrow(BadRequestException);

    // User has 300 days remaining; +30 days = 330 <= 365 -> allowed
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      vipExpiresAt: new Date(Date.now() + 300 * DAY_MS),
    });
    const createdOrder = {
      id: 'order-1',
      userId: 'user-1',
      packageId: 'pkg-1',
      planSlug: 'vip-basico',
      tier: 'BASIC',
      durationDays: 30,
      amountCents: 600,
      status: VipOrderStatus.PENDING,
      provider: 'livepix',
      checkoutUrl: null,
      expiresAt: new Date(Date.now() + 1800_000),
      confirmedAt: null,
      reversedAt: null,
      createdAt: new Date(),
    };
    prisma.vipOrder.create.mockResolvedValue(createdOrder);
    paymentProvider.createCheckout.mockResolvedValue({
      reference: 'lp-ref-1',
      checkoutUrl: 'https://livepix.gg/pay/1',
    });
    prisma.vipOrder.update.mockResolvedValue({
      ...createdOrder,
      checkoutUrl: 'https://livepix.gg/pay/1',
    });

    const checkout = await service.createCheckout('user-1', {
      packageCode: 'basic-30d',
      idempotencyKey: 'key-2',
    });
    expect(checkout.checkoutUrl).toBe('https://livepix.gg/pay/1');
  });

  it('rejects reused idempotencyKey for a different package', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      packageId: 'other-pkg',
      amountCents: 1620,
      status: VipOrderStatus.PENDING,
      checkoutUrl: 'https://livepix.gg/pay/old',
    });
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'dup-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('settles order idempotently, stacks from vipExpiresAt, and syncs Discord role', async () => {
    const existingExpiry = new Date(Date.now() + 15 * DAY_MS);
    const tx = {
      vipOrder: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'order-1',
          userId: 'user-1',
          tier: 'BASIC',
          durationDays: 30,
        }),
      },
      user: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          vipExpiresAt: existingExpiry,
          discordUserId: '123456789012345678',
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    );

    await service.settleOrder('order-1');

    const updateData = tx.user.update.mock.calls[0][0].data;
    expect(updateData.vipExpiresAt.getTime()).toBe(
      existingExpiry.getTime() + 30 * DAY_MS,
    );
    expect(updateData.vipAccumulatedDays).toEqual({ increment: 30 });
    expect(updateData.discordRoleSyncStatus).toBe(
      DiscordRoleSyncStatus.PENDING,
    );
    expect(discordService.syncUserRole).toHaveBeenCalledWith('user-1');

    // Second call (already PAID) should be a no-op
    tx.vipOrder.updateMany.mockResolvedValue({ count: 0 });
    tx.user.update.mockClear();
    discordService.syncUserRole.mockClear();
    await service.settleOrder('order-1');
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(discordService.syncUserRole).not.toHaveBeenCalled();
  });

  it('reverses paid order, subtracts days, clears tier if expired, and revokes Discord role', async () => {
    prisma.vipOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      userId: 'user-1',
      durationDays: 30,
      status: VipOrderStatus.PAID,
    });
    const tx = {
      vipOrder: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          vipExpiresAt: new Date(Date.now() + 10 * DAY_MS),
          vipAccumulatedDays: 30,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    );

    const handled = await service.reverseOrderByReference('lp-ref');
    expect(handled).toBe(true);
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: expect.objectContaining({
        vipExpiresAt: null,
        vipTier: null,
        vipAccumulatedDays: 0,
      }),
    });
    expect(discordService.syncUserRole).toHaveBeenCalledWith('user-1');
  });

  it('rejects invalid LivePix webhook secret', async () => {
    configService.get.mockReturnValue('expected-secret');
    await expect(
      service.handleWebhook('wrong-secret', { reference: 'x' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('retries serializable transaction on P2034', async () => {
    const p2034 = new Prisma.PrismaClientKnownRequestError('conflict', {
      code: 'P2034',
      clientVersion: 'test',
    });
    const tx = {
      vipOrder: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prisma.$transaction
      .mockRejectedValueOnce(p2034)
      .mockImplementationOnce((cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx),
      );

    await expect(service.settleOrder('order-1')).resolves.toBeUndefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('throws NotFoundException when admin grants VIP to unknown user', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(
      service.grantVip({ userIdentifier: 'nobody', days: 30 }),
    ).rejects.toThrow(NotFoundException);
  });
});

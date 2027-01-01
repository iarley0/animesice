import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DiscordRoleSyncStatus,
  NotificationType,
  Prisma,
  VipOrderStatus,
} from '@prisma/client';
import {
  VIP_PERKS_DEFAULTS,
  computeVipEntitlement,
  getVipEvolutionTier,
  isUserPaidVipActive,
  isValidVipAvatarFrame,
  isValidVipNameStyle,
  readVipPerksConfig,
  serializePublicVipFields,
} from './vip.entitlement';
import { LivePixVipPaymentProvider } from './vip-payment-provider.interface';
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
      updateMany: jest.fn(),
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

  const fullOrder = (overrides: Record<string, unknown> = {}) => ({
    id: 'order-1',
    userId: 'user-1',
    packageId: 'pkg-1',
    planSlug: 'vip-basico',
    tier: 'BASIC',
    durationDays: 30,
    amountCents: 600,
    status: VipOrderStatus.PENDING,
    provider: 'livepix',
    checkoutUrl: 'https://livepix.gg/pay/1',
    reference: 'lp-ref-1',
    expiresAt: new Date(Date.now() + 1800_000),
    confirmedAt: null,
    reversedAt: null,
    createdAt: new Date(),
    ...overrides,
  });

  const entitlementUser = (overrides: Record<string, unknown> = {}) => ({
    role: 'USER',
    vipTier: 'BASIC',
    vipExpiresAt: new Date(Date.now() + 30 * DAY_MS),
    vipAccumulatedDays: 30,
    vipNameStyle: 'aurora',
    vipAvatarFrame: 'crystal',
    supporterVipUntil: null,
    ...overrides,
  });

  const withNodeEnv = async (
    value: string,
    fn: () => Promise<void>,
  ): Promise<void> => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = value;
    try {
      await fn();
    } finally {
      if (previous === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previous;
      }
    }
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

  // ── config() ────────────────────────────────────────────────────────

  it('config() falls back to defaults and the Discord invite when no setting row exists', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue(null);
    const cfg = await service.config();
    expect(cfg).toMatchObject({
      maxAccumulatedDays: 365,
      adblockMode: 'soft',
      discordInviteUrl: 'https://discord.gg/jnwvQhtABa',
    });
  });

  it('config() merges the stored JSON and trims the stored Discord invite', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({
        maxAccumulatedDays: 730,
        discordInviteUrl: '  https://discord.gg/custom  ',
      }),
    });
    const cfg = await service.config();
    expect(cfg.maxAccumulatedDays).toBe(730);
    expect(cfg.discordInviteUrl).toBe('https://discord.gg/custom');
  });

  it('config() falls back to the Discord invite when the stored invite is blank', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ discordInviteUrl: '   ' }),
    });
    const cfg = await service.config();
    expect(cfg.discordInviteUrl).toBe('https://discord.gg/jnwvQhtABa');
  });

  it('config() returns defaults when the stored value is invalid JSON', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({ value: '{oops' });
    const cfg = await service.config();
    expect(cfg).toMatchObject({
      maxAccumulatedDays: 365,
      discordInviteUrl: 'https://discord.gg/jnwvQhtABa',
    });
  });

  it('config() treats an empty-string stored value as absent', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({ value: '' });
    const cfg = await service.config();
    expect(cfg.maxAccumulatedDays).toBe(365);
  });

  // ── getAdblockPublicConfig / getPublicData ──────────────────────────

  it('getAdblockPublicConfig exposes the cheapest active package price/duration', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue({
      priceCents: 1620,
      durationDays: 90,
      label: 'Trimestral (90 dias)',
    });
    await expect(service.getAdblockPublicConfig()).resolves.toEqual({
      mode: 'soft',
      countdownSeconds: 8,
      snoozeMinutes: 30,
      basicMonthlyPriceCents: 1620,
      basicMonthlyDurationDays: 90,
    });
  });

  it('getAdblockPublicConfig falls back to 600/30 when no active package exists', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(null);
    const cfg = await service.getAdblockPublicConfig();
    expect(cfg.basicMonthlyPriceCents).toBe(600);
    expect(cfg.basicMonthlyDurationDays).toBe(30);
  });

  it('getPublicData returns guest view (userStatus null) with mapped plans/packages', async () => {
    discordService.isOAuthConfigured.mockReturnValue(true);
    discordService.isBotConfigured.mockReturnValue(false);
    prisma.vipPlan.findMany.mockResolvedValue([
      {
        id: 'plan-1',
        slug: 'vip-basico',
        name: 'VIP Básico',
        description: 'desc',
        badgeLabel: 'VIP',
        tier: 'BASIC',
        packages: [
          {
            id: 'pkg-1',
            code: 'basic-30d',
            label: 'Mensal (30 dias)',
            durationDays: 30,
            priceCents: 600,
          },
        ],
      },
    ]);

    const result = await service.getPublicData();
    expect(result.userStatus).toBeNull();
    expect(result.config).toMatchObject({
      paymentAvailable: true,
      discordOAuthAvailable: true,
      discordBotAvailable: false,
    });
    expect(result.plans).toEqual([
      {
        id: 'plan-1',
        slug: 'vip-basico',
        name: 'VIP Básico',
        description: 'desc',
        badgeLabel: 'VIP',
        tier: 'BASIC',
        packages: [
          {
            id: 'pkg-1',
            code: 'basic-30d',
            label: 'Mensal (30 dias)',
            durationDays: 30,
            priceCents: 600,
          },
        ],
      },
    ]);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('getPublicData includes entitlement + Discord linkage for a logged-in VIP user', async () => {
    const linkedAt = new Date();
    prisma.vipPlan.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({
      ...entitlementUser({ vipAccumulatedDays: 90 }),
      supporterVipUntil: null,
      discordUserId: '123456789012345678',
      discordUsername: 'ana',
      discordAvatar: 'https://cdn.example/ana.png',
      discordLinkedAt: linkedAt,
      discordRoleSyncStatus: DiscordRoleSyncStatus.SYNCED,
      discordRoleSyncedAt: linkedAt,
    });

    const result = await service.getPublicData('user-1');
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } }),
    );
    expect(result.userStatus).toMatchObject({
      isVip: true,
      vipTier: 'BASIC',
      vipMonths: 3,
      vipNameStyle: 'aurora',
      vipAvatarFrame: 'crystal',
      discord: {
        linked: true,
        discordUsername: 'ana',
        discordAvatar: 'https://cdn.example/ana.png',
        syncStatus: DiscordRoleSyncStatus.SYNCED,
      },
    });
  });

  it('getPublicData returns userStatus null when the user id does not resolve', async () => {
    prisma.vipPlan.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue(null);
    const result = await service.getPublicData('missing-user');
    expect(result.userStatus).toBeNull();
  });

  it('ensureDefaultCatalog resets the memoized promise after a seed failure so a retry can succeed', async () => {
    prisma.vipPlan.upsert.mockRejectedValueOnce(new Error('db down'));
    await expect(service.ensureDefaultCatalog()).rejects.toThrow('db down');

    prisma.vipPlan.upsert.mockResolvedValue({
      id: 'plan-1',
      slug: 'vip-basico',
    });
    await expect(service.ensureDefaultCatalog()).resolves.toBeUndefined();
    expect(prisma.vipPlan.upsert).toHaveBeenCalledTimes(2);
  });

  it('LivePixVipPaymentProvider delegates configuration, checkout and payment checks', async () => {
    const livepix = {
      isConfigured: jest.fn().mockReturnValue(true),
      createPaymentCharge: jest.fn().mockResolvedValue({
        reference: 'r1',
        checkoutUrl: 'https://pay.example/1',
      }),
      isPaid: jest.fn().mockResolvedValue(true),
    };
    const provider = new LivePixVipPaymentProvider(
      livepix as unknown as import('@/billing/livepix.service').LivePixService,
    );
    expect(provider.providerName).toBe('livepix');
    expect(provider.isConfigured()).toBe(true);
    await expect(
      provider.createCheckout(600, 'https://animesice.app/vip?order=1'),
    ).resolves.toEqual({
      reference: 'r1',
      checkoutUrl: 'https://pay.example/1',
    });
    await expect(provider.isPaid('r1', 600)).resolves.toBe(true);
    expect(livepix.createPaymentCharge).toHaveBeenCalledWith(
      600,
      'https://animesice.app/vip?order=1',
    );
  });

  // ── createCheckout branches ──────────────────────────────────────────

  const mockSuccessfulCheckout = (expiresAt: Date | null) => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(null);
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      vipExpiresAt: expiresAt,
    });
    const created = fullOrder({ checkoutUrl: null });
    prisma.vipOrder.create.mockResolvedValue(created);
    paymentProvider.createCheckout.mockResolvedValue({
      reference: 'lp-ref-1',
      checkoutUrl: 'https://livepix.gg/pay/1',
    });
    prisma.vipOrder.update.mockResolvedValue({
      ...created,
      checkoutUrl: 'https://livepix.gg/pay/1',
    });
    return created;
  };

  it('createCheckout throws ServiceUnavailable when the payment provider is not configured', async () => {
    paymentProvider.isConfigured.mockReturnValue(false);
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'k1',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(prisma.vipPackage.findFirst).not.toHaveBeenCalled();
  });

  it('createCheckout throws BadRequest when the package is missing or inactive', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(null);
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'nope',
        idempotencyKey: 'k1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('createCheckout returns the prior order when the idempotency key was already fully created', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(fullOrder());

    const result = await service.createCheckout('user-1', {
      packageCode: 'basic-30d',
      idempotencyKey: 'dup-key',
    });
    expect(result).toMatchObject({
      id: 'order-1',
      checkoutUrl: 'https://livepix.gg/pay/1',
      status: VipOrderStatus.PENDING,
    });
    expect(prisma.vipOrder.create).not.toHaveBeenCalled();
  });

  it('createCheckout rejects a reused key whose prior order has a different amount', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(
      fullOrder({ amountCents: 999 }),
    );
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'dup-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('createCheckout rejects a reused key while the prior pending order has no checkout URL yet', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(
      fullOrder({ checkoutUrl: null }),
    );
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'dup-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('createCheckout bases the projection on now for a user without VIP expiry and strips FRONTEND_URL slash suffixes', async () => {
    mockSuccessfulCheckout(null);
    configService.get.mockImplementation((key: string) =>
      key === 'FRONTEND_URL' ? 'https://animesice.app///' : undefined,
    );

    const result = await service.createCheckout('user-1', {
      packageCode: 'basic-30d',
      idempotencyKey: 'fresh-key',
    });
    expect(result.checkoutUrl).toBe('https://livepix.gg/pay/1');
    expect(paymentProvider.createCheckout).toHaveBeenCalledWith(
      600,
      'https://animesice.app/vip?order=order-1',
    );
  });

  it('createCheckout bases the projection on now for a user whose VIP already expired', async () => {
    mockSuccessfulCheckout(new Date(Date.now() - DAY_MS));
    const result = await service.createCheckout('user-1', {
      packageCode: 'basic-30d',
      idempotencyKey: 'fresh-key-2',
    });
    expect(result.checkoutUrl).toBe('https://livepix.gg/pay/1');
  });

  const p2002Error = () =>
    new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });

  const setupP2002Race = (concurrent: ReturnType<typeof fullOrder> | null) => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(concurrent);
    prisma.user.findUniqueOrThrow.mockResolvedValue({ vipExpiresAt: null });
  };

  it('createCheckout returns the concurrent order when create loses the P2002 race but a matching order exists', async () => {
    setupP2002Race(fullOrder());
    prisma.vipOrder.create.mockRejectedValue(p2002Error());

    const result = await service.createCheckout('user-1', {
      packageCode: 'basic-30d',
      idempotencyKey: 'race-key',
    });
    expect(result).toMatchObject({
      id: 'order-1',
      checkoutUrl: 'https://livepix.gg/pay/1',
    });
    expect(paymentProvider.createCheckout).not.toHaveBeenCalled();
  });

  it('createCheckout rejects the concurrent order when it has a different package', async () => {
    setupP2002Race(fullOrder({ packageId: 'other-pkg' }));
    prisma.vipOrder.create.mockRejectedValue(p2002Error());
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'race-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('createCheckout rejects the concurrent order while it has no checkout URL yet', async () => {
    setupP2002Race(fullOrder({ checkoutUrl: null }));
    prisma.vipOrder.create.mockRejectedValue(p2002Error());
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'race-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('createCheckout rethrows the P2002 error when no concurrent order can be found', async () => {
    setupP2002Race(null);
    const error = p2002Error();
    prisma.vipOrder.create.mockRejectedValue(error);
    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'race-key',
      }),
    ).rejects.toThrow(error);
  });

  it('createCheckout rethrows non-P2002 create errors without the concurrent lookup', async () => {
    prisma.vipPackage.findFirst.mockResolvedValue(pkgRow);
    prisma.vipOrder.findUnique.mockResolvedValue(null);
    prisma.user.findUniqueOrThrow.mockResolvedValue({ vipExpiresAt: null });
    prisma.vipOrder.create.mockRejectedValue(new Error('db exploded'));

    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'boom-key',
      }),
    ).rejects.toThrow('db exploded');
    expect(prisma.vipOrder.findUnique).toHaveBeenCalledTimes(1);
  });

  it('createCheckout expires the created order and rethrows when the provider charge fails', async () => {
    mockSuccessfulCheckout(null);
    paymentProvider.createCheckout.mockRejectedValue(new Error('livepix down'));
    prisma.vipOrder.update.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.EXPIRED }),
    );

    await expect(
      service.createCheckout('user-1', {
        packageCode: 'basic-30d',
        idempotencyKey: 'charge-fail-key',
      }),
    ).rejects.toThrow('livepix down');
    expect(prisma.vipOrder.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: VipOrderStatus.EXPIRED },
    });
  });

  // ── getOrderStatus ───────────────────────────────────────────────────

  it('getOrderStatus throws NotFound for an order of another user / unknown id', async () => {
    prisma.vipOrder.findFirst.mockResolvedValue(null);
    await expect(service.getOrderStatus('user-1', 'nope')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.vipOrder.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('getOrderStatus settles a pending order just paid at the provider, then returns fresh status + entitlement', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findFirst.mockResolvedValue(fullOrder());
    paymentProvider.isPaid.mockResolvedValue(true);
    prisma.vipOrder.findUniqueOrThrow.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.PAID }),
    );
    prisma.user.findUnique.mockResolvedValue(entitlementUser());

    const result = await service.getOrderStatus('user-1', 'order-1');
    expect(paymentProvider.isPaid).toHaveBeenCalledWith('lp-ref-1', 600);
    expect(settleSpy).toHaveBeenCalledWith('order-1');
    expect(result.status).toBe(VipOrderStatus.PAID);
    expect(result.entitlement).toMatchObject({
      isVip: true,
      vipNameStyle: 'aurora',
    });
  });

  it('getOrderStatus leaves a pending, unpaid, unexpired order untouched', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findFirst.mockResolvedValue(fullOrder());
    paymentProvider.isPaid.mockResolvedValue(false);
    prisma.vipOrder.findUniqueOrThrow.mockResolvedValue(fullOrder());
    prisma.user.findUnique.mockResolvedValue(entitlementUser());

    const result = await service.getOrderStatus('user-1', 'order-1');
    expect(settleSpy).not.toHaveBeenCalled();
    expect(prisma.vipOrder.updateMany).not.toHaveBeenCalled();
    expect(result.status).toBe(VipOrderStatus.PENDING);
  });

  it('getOrderStatus expires a pending order past its TTL without consulting the provider when there is no reference', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findFirst.mockResolvedValue(
      fullOrder({
        reference: null,
        expiresAt: new Date(Date.now() - 1000),
      }),
    );
    prisma.vipOrder.updateMany.mockResolvedValue({ count: 1 });
    prisma.vipOrder.findUniqueOrThrow.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.EXPIRED }),
    );
    prisma.user.findUnique.mockResolvedValue(null);

    const result = await service.getOrderStatus('user-1', 'order-1');
    expect(paymentProvider.isPaid).not.toHaveBeenCalled();
    expect(settleSpy).not.toHaveBeenCalled();
    expect(prisma.vipOrder.updateMany).toHaveBeenCalledWith({
      where: { id: 'order-1', status: VipOrderStatus.PENDING },
      data: { status: VipOrderStatus.EXPIRED },
    });
    expect(result.status).toBe(VipOrderStatus.EXPIRED);
    expect(result.entitlement.isVip).toBe(false);
  });

  it('getOrderStatus expires a pending, unpaid order past its TTL even when a reference exists', async () => {
    prisma.vipOrder.findFirst.mockResolvedValue(
      fullOrder({ expiresAt: new Date(Date.now() - 1000) }),
    );
    paymentProvider.isPaid.mockResolvedValue(false);
    prisma.vipOrder.updateMany.mockResolvedValue({ count: 1 });
    prisma.vipOrder.findUniqueOrThrow.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.EXPIRED }),
    );
    prisma.user.findUnique.mockResolvedValue(entitlementUser());

    const result = await service.getOrderStatus('user-1', 'order-1');
    expect(prisma.vipOrder.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: VipOrderStatus.EXPIRED },
      }),
    );
    expect(result.status).toBe(VipOrderStatus.EXPIRED);
  });

  it('getOrderStatus returns a terminal order without provider/settle side effects', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findFirst.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.PAID }),
    );
    prisma.vipOrder.findUniqueOrThrow.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.PAID }),
    );
    prisma.user.findUnique.mockResolvedValue(entitlementUser());

    const result = await service.getOrderStatus('user-1', 'order-1');
    expect(paymentProvider.isPaid).not.toHaveBeenCalled();
    expect(settleSpy).not.toHaveBeenCalled();
    expect(result.status).toBe(VipOrderStatus.PAID);
  });

  // ── webhook handling ─────────────────────────────────────────────────

  it('handleWebhook accepts the correct secret and returns ok (even for an event without reference)', async () => {
    configService.get.mockImplementation((key: string) =>
      key === 'LIVEPIX_WEBHOOK_SECRET' ? 'expected-secret' : undefined,
    );
    await expect(service.handleWebhook('expected-secret', {})).resolves.toEqual(
      { ok: true },
    );
  });

  it('handleWebhook rejects a same-length wrong secret and a missing secret', async () => {
    configService.get.mockReturnValue('expected-secret');
    await expect(
      service.handleWebhook('expected-secreX', { reference: 'x' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.handleWebhook(undefined, { reference: 'x' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('handleWebhook rejects every call when no webhook secret is configured', async () => {
    configService.get.mockReturnValue(undefined);
    await expect(service.handleWebhook(undefined, {})).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.handleWebhook('', {})).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('handleVerifiedWebhookEvent ignores payloads without any reference', async () => {
    await expect(service.handleVerifiedWebhookEvent({})).resolves.toBe(false);
    await expect(
      service.handleVerifiedWebhookEvent({ resource: {} }),
    ).resolves.toBe(false);
    await expect(
      service.handleVerifiedWebhookEvent({ event: 'payment.paid' }),
    ).resolves.toBe(false);
    expect(prisma.vipOrder.findUnique).not.toHaveBeenCalled();
  });

  it('handleVerifiedWebhookEvent returns false for an unknown reference (resource fallback)', async () => {
    prisma.vipOrder.findUnique.mockResolvedValue(null);
    await expect(
      service.handleVerifiedWebhookEvent({
        resource: { reference: 'unknown-ref' },
      }),
    ).resolves.toBe(false);
  });

  it('handleVerifiedWebhookEvent reverses on payment.reversed without consulting isPaid', async () => {
    const reverseSpy = jest
      .spyOn(service, 'reverseOrderByReference')
      .mockResolvedValue(true);
    prisma.vipOrder.findUnique.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.PAID }),
    );

    await expect(
      service.handleVerifiedWebhookEvent({
        reference: 'lp-ref-1',
        event: 'payment.reversed',
      }),
    ).resolves.toBe(true);
    expect(reverseSpy).toHaveBeenCalledWith('lp-ref-1');
    expect(paymentProvider.isPaid).not.toHaveBeenCalled();
  });

  it('handleVerifiedWebhookEvent settles a pending order confirmed paid (resource reference fallback)', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findUnique.mockResolvedValue(fullOrder());
    paymentProvider.isPaid.mockResolvedValue(true);

    await expect(
      service.handleVerifiedWebhookEvent({
        resource: { reference: 'lp-ref-1' },
        event: 'payment.paid',
      }),
    ).resolves.toBe(true);
    expect(settleSpy).toHaveBeenCalledWith('order-1');
  });

  it('handleVerifiedWebhookEvent does not settle a pending order the provider does not confirm', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findUnique.mockResolvedValue(fullOrder());
    paymentProvider.isPaid.mockResolvedValue(false);

    await expect(
      service.handleVerifiedWebhookEvent({
        reference: 'lp-ref-1',
        event: 'payment.paid',
      }),
    ).resolves.toBe(true);
    expect(settleSpy).not.toHaveBeenCalled();
  });

  it('handleVerifiedWebhookEvent acknowledges non-pending orders without side effects', async () => {
    const settleSpy = jest
      .spyOn(service, 'settleOrder')
      .mockResolvedValue(undefined);
    prisma.vipOrder.findUnique.mockResolvedValue(
      fullOrder({ status: VipOrderStatus.PAID }),
    );

    await expect(
      service.handleVerifiedWebhookEvent({
        reference: 'lp-ref-1',
        event: 'payment.paid',
      }),
    ).resolves.toBe(true);
    expect(paymentProvider.isPaid).not.toHaveBeenCalled();
    expect(settleSpy).not.toHaveBeenCalled();
  });

  // ── settle / reverse / retry extra branches ──────────────────────────

  it('settleOrder bases expiry on now and skips the Discord pending flag when the user has no Discord link', async () => {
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
          vipExpiresAt: new Date(Date.now() - DAY_MS),
          discordUserId: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    );
    const before = Date.now();

    await service.settleOrder('order-1');

    const updateData = tx.user.update.mock.calls[0][0].data;
    expect(updateData.vipExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 29 * DAY_MS,
    );
    expect(updateData.vipExpiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 31 * DAY_MS,
    );
    expect(updateData).not.toHaveProperty('discordRoleSyncStatus');
    expect(discordService.syncUserRole).toHaveBeenCalledWith('user-1');
  });

  it('reverseOrderByReference returns false when the reference is unknown', async () => {
    prisma.vipOrder.findUnique.mockResolvedValue(null);
    await expect(service.reverseOrderByReference('nope')).resolves.toBe(false);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('reverseOrderByReference is a no-op (but still true) when the order is no longer PAID', async () => {
    prisma.vipOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      userId: 'user-1',
      durationDays: 30,
      status: VipOrderStatus.PAID,
    });
    const tx = {
      vipOrder: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      user: {
        findUniqueOrThrow: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    );

    await expect(service.reverseOrderByReference('lp-ref')).resolves.toBe(true);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(discordService.syncUserRole).not.toHaveBeenCalled();
  });

  it('reverseOrderByReference keeps the tier when enough VIP days remain after subtraction', async () => {
    prisma.vipOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      userId: 'user-1',
      durationDays: 30,
      status: VipOrderStatus.PAID,
    });
    const expiry = new Date(Date.now() + 90 * DAY_MS);
    const tx = {
      vipOrder: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          vipExpiresAt: expiry,
          vipAccumulatedDays: 120,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    );

    await expect(service.reverseOrderByReference('lp-ref')).resolves.toBe(true);
    const updateData = tx.user.update.mock.calls[0][0].data;
    expect(updateData.vipExpiresAt.getTime()).toBe(
      expiry.getTime() - 30 * DAY_MS,
    );
    expect(updateData.vipAccumulatedDays).toBe(90);
    expect(updateData).not.toHaveProperty('vipTier');
    expect(discordService.syncUserRole).toHaveBeenCalledWith('user-1');
  });

  it('runSerializableWithRetry rethrows non-P2034 errors immediately', async () => {
    prisma.$transaction.mockRejectedValue(new Error('boom'));
    await expect(service.settleOrder('order-1')).rejects.toThrow('boom');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('runSerializableWithRetry rethrows the P2034 error after the final attempt', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError('conflict', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prisma.$transaction.mockRejectedValue(conflict);

    let caught: unknown;
    try {
      await service.settleOrder('order-1');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(conflict);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  // ── sendExpiryReminders (cron) ───────────────────────────────────────

  it('sendExpiryReminders is a no-op in the test environment', async () => {
    await withNodeEnv('test', () => service.sendExpiryReminders());
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('sendExpiryReminders stops when expiry reminders are configured off (0 days)', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ expiryReminderDays: 0 }),
    });
    await withNodeEnv('production', () => service.sendExpiryReminders());
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('sendExpiryReminders notifies due subscribers once, skips already-notified/null-expiry users and escapes HTML in the display name', async () => {
    const dueAt = new Date(Date.now() + 2 * DAY_MS);
    const dueLater = new Date(Date.now() + DAY_MS);
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ expiryReminderDays: 3 }),
    });
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        email: 'ana@example.com',
        name: ` <Ana & "Maria"> 'VIP' `,
        userName: 'ana',
        vipExpiresAt: dueAt,
        vipExpiryNotifiedFor: null,
      },
      {
        id: 'u2',
        email: 'bob@example.com',
        name: 'Bob',
        userName: 'bob',
        vipExpiresAt: null,
        vipExpiryNotifiedFor: null,
      },
      {
        id: 'u3',
        email: 'cat@example.com',
        name: 'Cat',
        userName: 'cat',
        vipExpiresAt: dueAt,
        vipExpiryNotifiedFor: dueAt,
      },
      {
        id: 'u4',
        email: 'dan@example.com',
        name: null,
        userName: null,
        vipExpiresAt: dueLater,
        vipExpiryNotifiedFor: new Date(Date.now() - DAY_MS),
      },
      {
        id: 'u5',
        email: 'bia@example.com',
        name: '   ',
        userName: 'bia',
        vipExpiresAt: dueLater,
        vipExpiryNotifiedFor: null,
      },
    ]);
    prisma.user.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.user.update.mockResolvedValue({});
    configService.get.mockImplementation((key: string) =>
      key === 'FRONTEND_URL' ? 'https://animesice.app/' : undefined,
    );

    await withNodeEnv('production', () => service.sendExpiryReminders());

    expect(notifications.create).toHaveBeenCalledTimes(3);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        type: NotificationType.SYSTEM,
      }),
    );
    expect(mail.send).toHaveBeenCalledTimes(3);
    const firstMail = mail.send.mock.calls[0][0] as { html: string };
    expect(firstMail.html).toContain(
      '&lt;Ana &amp; &quot;Maria&quot;&gt; &#39;VIP&#39;',
    );
    expect(firstMail.html).not.toContain('<Ana');
    // u4 falls back to 'assinante'; u5 (blank name) falls back to userName.
    const secondMail = mail.send.mock.calls[1][0] as { html: string };
    expect(secondMail.html).toContain('Olá, assinante!');
    const thirdMail = mail.send.mock.calls[2][0] as { html: string };
    expect(thirdMail.html).toContain('Olá, bia!');
    expect(prisma.user.update).toHaveBeenCalledTimes(3);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { vipExpiryNotifiedFor: dueAt, vipReminderClaimedAt: dueAt },
    });
  });

  it('sendExpiryReminders swallows notification/mail/update failures per candidate (cron must not crash)', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ expiryReminderDays: 3 }),
    });
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        email: 'ana@example.com',
        name: 'Ana',
        userName: 'ana',
        vipExpiresAt: new Date(Date.now() + DAY_MS),
        vipExpiryNotifiedFor: null,
      },
    ]);
    prisma.user.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    notifications.create.mockRejectedValue(new Error('notif down'));
    mail.send.mockRejectedValue(new Error('smtp down'));
    prisma.user.update.mockRejectedValue(new Error('db down'));

    await withNodeEnv('production', () => service.sendExpiryReminders());
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
    // Não marca como notificado quando os dois canais falharam.
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('sendExpiryReminders pagina via cursor além dos 100 primeiros já notificados sem starvation', async () => {
    const dueAt = new Date(Date.now() + DAY_MS);
    prisma.siteSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ expiryReminderDays: 3 }),
    });
    const firstPage = Array.from({ length: 100 }, (_, i) => ({
      id: `notified-${String(i).padStart(3, '0')}`,
      email: `n${i}@example.com`,
      name: `User ${i}`,
      userName: `u${i}`,
      vipExpiresAt: dueAt,
      vipExpiryNotifiedFor: dueAt,
    }));
    const eligibleDueAt = new Date(dueAt.getTime() + 1000);
    const secondPage = [
      {
        id: 'eligible-101',
        email: 'u101@example.com',
        name: 'User 101',
        userName: 'u101',
        vipExpiresAt: eligibleDueAt,
        vipExpiryNotifiedFor: null,
      },
    ];
    prisma.user.findMany
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.update.mockResolvedValue({});

    await withNodeEnv('production', () => service.sendExpiryReminders());

    expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'eligible-101' }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'eligible-101' },
      data: {
        vipExpiryNotifiedFor: eligibleDueAt,
        vipReminderClaimedAt: eligibleDueAt,
      },
    });
  });

  // ── entitlement helpers exported from vip.entitlement ────────────────

  it('computeVipEntitlement handles null users, expired VIP/supporter, invalid cosmetics and tier defaults', () => {
    const now = Date.parse('2026-12-14T00:00:00Z');
    const empty = {
      isVip: false,
      isSupporterVip: false,
      hasAdFree: false,
      vipTier: null,
      vipExpiresAt: null,
      vipMonths: 0,
      remainingVipDays: 0,
      vipNameStyle: null,
      vipAvatarFrame: null,
    };
    expect(computeVipEntitlement(null, now)).toEqual(empty);
    expect(computeVipEntitlement(undefined, now)).toEqual(empty);

    const expired = computeVipEntitlement(
      {
        role: 'USER',
        vipTier: 'PLUS',
        vipExpiresAt: new Date(now - DAY_MS),
        vipAccumulatedDays: 90,
        supporterVipUntil: new Date(now - DAY_MS),
        vipNameStyle: 'aurora',
        vipAvatarFrame: 'crystal',
      },
      now,
    );
    expect(expired).toMatchObject({
      isVip: false,
      isSupporterVip: false,
      hasAdFree: false,
      vipTier: null,
      vipMonths: 3,
      remainingVipDays: 0,
      vipNameStyle: null,
      vipAvatarFrame: null,
    });

    const paidDefaultTier = computeVipEntitlement(
      {
        role: 'USER',
        vipTier: null,
        vipExpiresAt: new Date(now + 1.2 * DAY_MS),
        vipAccumulatedDays: -45,
        vipNameStyle: 'not-a-style',
        vipAvatarFrame: 'not-a-frame',
      },
      now,
    );
    expect(paidDefaultTier).toMatchObject({
      isVip: true,
      vipTier: 'BASIC',
      vipMonths: 0,
      remainingVipDays: 2,
      vipNameStyle: null,
      vipAvatarFrame: null,
    });

    const superAdmin = computeVipEntitlement({ role: 'SUPERADMIN' }, now);
    expect(superAdmin).toMatchObject({ isVip: false, hasAdFree: true });
  });

  it('cosmetic validators accept only known values and reject non-strings', () => {
    expect(isValidVipNameStyle('prism')).toBe(true);
    expect(isValidVipNameStyle('PRISM')).toBe(false);
    expect(isValidVipNameStyle(42)).toBe(false);
    expect(isValidVipNameStyle(null)).toBe(false);
    expect(isValidVipNameStyle(undefined)).toBe(false);

    expect(isValidVipAvatarFrame('eclipse')).toBe(true);
    expect(isValidVipAvatarFrame('gold')).toBe(false);
    expect(isValidVipAvatarFrame({})).toBe(false);
    expect(isValidVipAvatarFrame(undefined)).toBe(false);
  });

  it('serializePublicVipFields exposes only the public VIP subset (null user included)', () => {
    const now = Date.parse('2026-12-14T00:00:00Z');
    expect(
      serializePublicVipFields(
        {
          vipTier: 'PLUS',
          vipExpiresAt: new Date(now + 5 * DAY_MS),
          vipAccumulatedDays: 95,
          vipNameStyle: 'sakura',
          vipAvatarFrame: 'neon-ice',
          supporterVipUntil: new Date(now + DAY_MS),
        },
        now,
      ),
    ).toEqual({
      isVip: true,
      vipTier: 'PLUS',
      vipMonths: 3,
      vipNameStyle: 'sakura',
      vipAvatarFrame: 'neon-ice',
    });
    expect(serializePublicVipFields(null, now)).toEqual({
      isVip: false,
      vipTier: null,
      vipMonths: 0,
      vipNameStyle: null,
      vipAvatarFrame: null,
    });
  });

  it('getVipEvolutionTier follows the month thresholds', () => {
    expect(getVipEvolutionTier(0)).toBe('Cristal');
    expect(getVipEvolutionTier(2)).toBe('Cristal');
    expect(getVipEvolutionTier(3)).toBe('Safira');
    expect(getVipEvolutionTier(5)).toBe('Safira');
    expect(getVipEvolutionTier(6)).toBe('Aurora');
    expect(getVipEvolutionTier(11)).toBe('Aurora');
    expect(getVipEvolutionTier(12)).toBe('Lendário');
    expect(getVipEvolutionTier(24)).toBe('Lendário');
  });

  const perksReader = (value: string | null) => ({
    siteSetting: {
      findUnique: jest.fn().mockResolvedValue({ value }),
    },
  });

  it('readVipPerksConfig falls back to defaults for missing reader, missing row/value and invalid JSON', async () => {
    expect(await readVipPerksConfig(null)).toEqual(VIP_PERKS_DEFAULTS);
    expect(await readVipPerksConfig(undefined)).toEqual(VIP_PERKS_DEFAULTS);
    expect(await readVipPerksConfig({})).toEqual(VIP_PERKS_DEFAULTS);
    expect(await readVipPerksConfig(perksReader(null))).toEqual(
      VIP_PERKS_DEFAULTS,
    );
    expect(
      await readVipPerksConfig({
        siteSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      }),
    ).toEqual(VIP_PERKS_DEFAULTS);
    expect(await readVipPerksConfig(perksReader('not json'))).toEqual(
      VIP_PERKS_DEFAULTS,
    );
  });

  it('readVipPerksConfig accepts valid stored perks including zero boundaries', async () => {
    const stored = {
      gachaDailyBonusPct: 0,
      gachaWatchCrystalsPct: 10,
      gachaExtraSpinsPerHour: 0,
      gachaMarketTaxPct: 0.5,
      animeRequestVoteWeight: 1,
    };
    await expect(
      readVipPerksConfig(perksReader(JSON.stringify(stored))),
    ).resolves.toEqual(stored);
  });

  it('readVipPerksConfig falls back per-field on invalid stored values', async () => {
    const invalid = {
      gachaDailyBonusPct: -1,
      gachaWatchCrystalsPct: '25',
      gachaExtraSpinsPerHour: 1.5,
      gachaMarketTaxPct: 1.5,
      animeRequestVoteWeight: 0,
    };
    await expect(
      readVipPerksConfig(perksReader(JSON.stringify(invalid))),
    ).resolves.toEqual(VIP_PERKS_DEFAULTS);

    const partiallyValid = {
      gachaDailyBonusPct: 50,
      gachaMarketTaxPct: -0.1,
      animeRequestVoteWeight: 2.5,
    };
    const result = await readVipPerksConfig(
      perksReader(JSON.stringify(partiallyValid)),
    );
    expect(result.gachaDailyBonusPct).toBe(50);
    expect(result.gachaMarketTaxPct).toBe(VIP_PERKS_DEFAULTS.gachaMarketTaxPct);
    expect(result.animeRequestVoteWeight).toBe(
      VIP_PERKS_DEFAULTS.animeRequestVoteWeight,
    );
  });

  it('isUserPaidVipActive handles empty id, missing reader/row, expired, active and lookup failure', async () => {
    const now = Date.parse('2026-12-14T00:00:00Z');
    const readerWith = (row: { vipExpiresAt?: Date | null } | null) => ({
      user: { findUnique: jest.fn().mockResolvedValue(row) },
    });

    expect(await isUserPaidVipActive(null, '', now)).toBe(false);
    expect(
      await isUserPaidVipActive(
        readerWith({ vipExpiresAt: new Date(now + DAY_MS) }),
        '',
        now,
      ),
    ).toBe(false);
    expect(await isUserPaidVipActive(null, 'u1', now)).toBe(false);
    expect(await isUserPaidVipActive({}, 'u1', now)).toBe(false);
    expect(
      await isUserPaidVipActive(
        readerWith({ vipExpiresAt: new Date(now + DAY_MS) }),
        'u1',
        now,
      ),
    ).toBe(true);
    expect(
      await isUserPaidVipActive(
        readerWith({ vipExpiresAt: new Date(now - DAY_MS) }),
        'u1',
        now,
      ),
    ).toBe(false);
    expect(
      await isUserPaidVipActive(readerWith({ vipExpiresAt: null }), 'u1', now),
    ).toBe(false);
    expect(await isUserPaidVipActive(readerWith(null), 'u1', now)).toBe(false);
    expect(
      await isUserPaidVipActive(
        {
          user: {
            findUnique: jest.fn().mockRejectedValue(new Error('db down')),
          },
        },
        'u1',
        now,
      ),
    ).toBe(false);
  });

  // ── Admin: summary / config / packages ───────────────────────────────

  it('getAdminSummary aggregates totals, treating null revenue sums as 0', async () => {
    const plans = [{ id: 'plan-1', slug: 'vip-basico', packages: [] }];
    prisma.vipPlan.findMany.mockResolvedValue(plans);
    discordService.getAdminHealth.mockResolvedValue({ botConfigured: true });
    prisma.user.count.mockResolvedValue(7);
    prisma.vipOrder.count.mockResolvedValueOnce(11).mockResolvedValueOnce(2);
    prisma.vipOrder.aggregate
      .mockResolvedValueOnce({ _sum: { amountCents: 12345 } })
      .mockResolvedValueOnce({ _sum: { amountCents: null } });

    const result = await service.getAdminSummary();
    expect(result.paymentAvailable).toBe(true);
    expect(result.plans).toEqual(plans);
    expect(result.discord).toEqual({ botConfigured: true });
    expect(result.totals).toEqual({
      activePaidVipUsers: 7,
      paidOrdersCount: 11,
      pendingOrdersCount: 2,
      totalRevenueCents: 12345,
      monthRevenueCents: 0,
    });

    prisma.vipOrder.aggregate.mockResolvedValue({
      _sum: { amountCents: null },
    });
    const zeroed = await service.getAdminSummary();
    expect(zeroed.totals.totalRevenueCents).toBe(0);
    expect(zeroed.totals.monthRevenueCents).toBe(0);
  });

  it('updateAdminConfig merges the dto, trims a custom invite and persists the setting', async () => {
    prisma.siteSetting.upsert.mockResolvedValue({});
    const result = await service.updateAdminConfig({
      adblockMode: 'hard',
      discordInviteUrl: '  https://discord.gg/new  ',
    });
    expect(result).toMatchObject({
      adblockMode: 'hard',
      maxAccumulatedDays: 365,
      discordInviteUrl: 'https://discord.gg/new',
    });
    expect(prisma.siteSetting.upsert).toHaveBeenCalledWith({
      where: { key: 'vip.config' },
      create: {
        key: 'vip.config',
        value: JSON.stringify(result),
      },
      update: { value: JSON.stringify(result) },
    });
  });

  it('updateAdminConfig keeps the current invite when the dto omits it or sends a blank one', async () => {
    prisma.siteSetting.upsert.mockResolvedValue({});
    const omitted = await service.updateAdminConfig({
      maxAccumulatedDays: 730,
    });
    expect(omitted.maxAccumulatedDays).toBe(730);
    expect(omitted.discordInviteUrl).toBe('https://discord.gg/jnwvQhtABa');

    const blank = await service.updateAdminConfig({
      discordInviteUrl: '   ',
    });
    expect(blank.discordInviteUrl).toBe('https://discord.gg/jnwvQhtABa');
  });

  it('updatePackage throws NotFound for an unknown package', async () => {
    prisma.vipPackage.findUnique.mockResolvedValue(null);
    await expect(
      service.updatePackage('nope', { label: 'Novo' }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.vipPackage.update).not.toHaveBeenCalled();
  });

  it('updatePackage trims the label and applies only the provided fields', async () => {
    prisma.vipPackage.findUnique.mockResolvedValue({ id: 'pkg-1' });
    prisma.vipPackage.update.mockResolvedValue({
      id: 'pkg-1',
      label: 'Novo',
      durationDays: 90,
      priceCents: 1620,
      active: false,
    });

    await service.updatePackage('pkg-1', {
      label: '  Novo  ',
      durationDays: 90,
      priceCents: 1620,
      active: false,
    });
    expect(prisma.vipPackage.update).toHaveBeenCalledWith({
      where: { id: 'pkg-1' },
      data: {
        label: 'Novo',
        durationDays: 90,
        priceCents: 1620,
        active: false,
      },
    });

    await service.updatePackage('pkg-1', {});
    expect(prisma.vipPackage.update).toHaveBeenLastCalledWith({
      where: { id: 'pkg-1' },
      data: {},
    });
  });

  // ── Admin: orders / subscribers listing ──────────────────────────────

  it('listAdminOrders paginates with defaults and maps orderDto + user/package', async () => {
    const row = fullOrder({
      user: {
        id: 'u1',
        name: 'Ana',
        userName: 'ana',
        email: 'ana@example.com',
      },
      package: { code: 'basic-30d', label: 'Mensal (30 dias)' },
    });
    prisma.vipOrder.findMany.mockResolvedValue([row]);
    prisma.vipOrder.count.mockResolvedValue(21);

    const result = await service.listAdminOrders({});
    expect(prisma.vipOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, skip: 0, take: 20 }),
    );
    expect(result.data[0]).toMatchObject({
      id: 'order-1',
      user: { id: 'u1', name: 'Ana' },
      package: { code: 'basic-30d' },
    });
    expect(result.meta).toEqual({
      total: 21,
      page: 1,
      limit: 20,
      totalPages: 2,
    });
  });

  it('listAdminOrders filters by status and trimmed search; totalPages is at least 1', async () => {
    prisma.vipOrder.findMany.mockResolvedValue([]);
    prisma.vipOrder.count.mockResolvedValue(0);

    const result = await service.listAdminOrders({
      page: 2,
      limit: 10,
      status: VipOrderStatus.PAID,
      search: '  ana  ',
    });
    expect(prisma.vipOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: expect.objectContaining({
          status: VipOrderStatus.PAID,
          OR: [
            { id: { contains: 'ana', mode: 'insensitive' } },
            {
              user: {
                OR: [
                  { email: { contains: 'ana', mode: 'insensitive' } },
                  { name: { contains: 'ana', mode: 'insensitive' } },
                  { userName: { contains: 'ana', mode: 'insensitive' } },
                ],
              },
            },
          ],
        }),
      }),
    );
    expect(result.meta).toEqual({
      total: 0,
      page: 2,
      limit: 10,
      totalPages: 1,
    });
  });

  const subscriberRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'u1',
    email: 'ana@example.com',
    name: 'Ana',
    userName: 'ana',
    vipTier: 'BASIC',
    vipExpiresAt: new Date(Date.now() + 30 * DAY_MS),
    vipAccumulatedDays: 60,
    discordUserId: null,
    discordUsername: null,
    discordRoleSyncStatus: null,
    discordRoleSyncedAt: null,
    ...overrides,
  });

  it('listAdminSubscribers defaults to the active filter and merges entitlement data', async () => {
    prisma.user.findMany.mockResolvedValue([subscriberRow()]);
    prisma.user.count.mockResolvedValue(1);

    const result = await service.listAdminSubscribers({});
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 20,
        where: { vipExpiresAt: { gt: expect.any(Date) } },
      }),
    );
    expect(result.data[0]).toMatchObject({
      id: 'u1',
      isVip: true,
      vipMonths: 2,
    });
    expect(result.meta).toEqual({
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });

  it('listAdminSubscribers supports the expired filter with search and pagination', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    const result = await service.listAdminSubscribers({
      filter: 'expired',
      page: 2,
      limit: 5,
      search: '  ana  ',
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 5,
        take: 5,
        where: expect.objectContaining({
          vipExpiresAt: { lte: expect.any(Date) },
          OR: expect.arrayContaining([
            { email: { contains: 'ana', mode: 'insensitive' } },
            { discordUsername: { contains: 'ana', mode: 'insensitive' } },
          ]),
        }),
      }),
    );
    expect(result.meta.totalPages).toBe(1);
  });

  it('listAdminSubscribers supports the all filter (any VIP history)', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(3);

    const result = await service.listAdminSubscribers({ filter: 'all' });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { vipExpiresAt: { not: null } },
            { vipAccumulatedDays: { gt: 0 } },
          ],
        },
      }),
    );
    expect(result.meta.total).toBe(3);
  });

  // ── grantVip / revokeVip ─────────────────────────────────────────────

  it('grantVip stacks onto the current expiry, applies the custom tier, flags Discord sync and resolves @handles', async () => {
    const currentExpiry = new Date(Date.now() + 10 * DAY_MS);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: currentExpiry,
      discordUserId: '123456789012345678',
    });
    prisma.user.update.mockResolvedValue({
      id: 'u1',
      email: 'ana@example.com',
      name: 'Ana',
      userName: 'ana',
      vipTier: 'PLUS',
      vipExpiresAt: new Date(currentExpiry.getTime() + 30 * DAY_MS),
      vipAccumulatedDays: 40,
      discordUserId: '123456789012345678',
      discordUsername: 'ana',
      discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
    });

    const result = await service.grantVip({
      userIdentifier: '  @Ana  ',
      days: 30,
      tier: '  PLUS  ',
      reason: 'comp',
    });

    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { id: '@Ana' },
            { email: { equals: '@ana', mode: 'insensitive' } },
            { userName: 'ana' },
          ],
        },
      }),
    );
    const updateArg = prisma.user.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data).toMatchObject({
      vipTier: 'PLUS',
      vipAccumulatedDays: { increment: 30 },
      vipExpiryNotifiedFor: null,
      discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
    });
    expect((updateArg.data.vipExpiresAt as Date).getTime()).toBe(
      currentExpiry.getTime() + 30 * DAY_MS,
    );
    expect(discordService.syncUserRole).toHaveBeenCalledWith('u1');
    expect(result).toMatchObject({ id: 'u1', isVip: true, vipTier: 'PLUS' });
  });

  it('grantVip starts from now for a user without VIP, defaults the tier to BASIC and skips the Discord flag', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: null,
      discordUserId: null,
    });
    const grantedExpiry = new Date(Date.now() + 15 * DAY_MS);
    prisma.user.update.mockResolvedValue({
      id: 'u1',
      email: 'ana@example.com',
      name: 'Ana',
      userName: 'ana',
      vipTier: 'BASIC',
      vipExpiresAt: grantedExpiry,
      vipAccumulatedDays: 15,
      discordUserId: null,
      discordUsername: null,
      discordRoleSyncStatus: null,
    });
    const before = Date.now();

    const result = await service.grantVip({
      userIdentifier: 'ana@example.com',
      days: 15,
    });

    const updateArg = prisma.user.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data.vipTier).toBe('BASIC');
    expect(updateArg.data).not.toHaveProperty('discordRoleSyncStatus');
    expect(
      (updateArg.data.vipExpiresAt as Date).getTime(),
    ).toBeGreaterThanOrEqual(before + 14 * DAY_MS);
    expect((updateArg.data.vipExpiresAt as Date).getTime()).toBeLessThanOrEqual(
      Date.now() + 16 * DAY_MS,
    );
    expect(result).toMatchObject({ isVip: true, vipTier: 'BASIC' });
  });

  it('grantVip falls back to BASIC for a blank tier and bases on now for an expired VIP', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: new Date(Date.now() - DAY_MS),
      discordUserId: null,
    });
    prisma.user.update.mockResolvedValue({
      id: 'u1',
      email: 'ana@example.com',
      name: 'Ana',
      userName: 'ana',
      vipTier: 'BASIC',
      vipExpiresAt: new Date(Date.now() + 5 * DAY_MS),
      vipAccumulatedDays: 5,
      discordUserId: null,
      discordUsername: null,
      discordRoleSyncStatus: null,
    });

    await service.grantVip({
      userIdentifier: 'ana',
      days: 5,
      tier: '   ',
    });
    const updateArg = prisma.user.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data.vipTier).toBe('BASIC');
  });

  it('grantVip rejects when the user is already past the accumulated-days cap', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: new Date(Date.now() + 400 * DAY_MS),
      discordUserId: null,
    });
    await expect(
      service.grantVip({ userIdentifier: 'ana', days: 30 }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('revokeVip throws NotFound for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.revokeVip({ userId: 'nope' })).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('revokeVip clears tier/expiry, syncs Discord and returns the entitlement (with and without reason)', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
    prisma.user.update.mockResolvedValue({
      id: 'u1',
      email: 'ana@example.com',
      name: 'Ana',
      userName: 'ana',
      vipTier: null,
      vipExpiresAt: null,
      vipAccumulatedDays: 90,
      discordUserId: '123456789012345678',
      discordUsername: 'ana',
      discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
    });

    const result = await service.revokeVip({
      userId: 'u1',
      reason: 'chargeback',
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        data: {
          vipTier: null,
          vipExpiresAt: null,
          vipExpiryNotifiedFor: null,
          vipReminderClaimedAt: null,
        },
      }),
    );
    expect(discordService.syncUserRole).toHaveBeenCalledWith('u1');
    expect(result).toMatchObject({ id: 'u1', isVip: false, vipTier: null });

    await service.revokeVip({ userId: 'u1' });
    expect(prisma.user.update).toHaveBeenCalledTimes(2);
  });

  // ── updateCosmetics ──────────────────────────────────────────────────

  it('updateCosmetics throws NotFound for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.updateCosmetics('nope', { vipNameStyle: 'aurora' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updateCosmetics rejects users without an active paid VIP (null or expired)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: null,
    });
    await expect(
      service.updateCosmetics('u1', { vipNameStyle: 'aurora' }),
    ).rejects.toThrow(ForbiddenException);

    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: new Date(Date.now() - DAY_MS),
    });
    await expect(
      service.updateCosmetics('u1', { vipNameStyle: 'aurora' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('updateCosmetics updates both cosmetics for an active VIP and returns the entitlement', async () => {
    const expiresAt = new Date(Date.now() + 30 * DAY_MS);
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: expiresAt,
    });
    prisma.user.update.mockResolvedValue({
      role: 'USER',
      vipTier: 'BASIC',
      vipExpiresAt: expiresAt,
      vipAccumulatedDays: 60,
      vipNameStyle: 'aurora',
      vipAvatarFrame: 'crystal',
      supporterVipUntil: null,
    });

    const result = await service.updateCosmetics('u1', {
      vipNameStyle: 'aurora',
      vipAvatarFrame: 'crystal',
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        data: { vipNameStyle: 'aurora', vipAvatarFrame: 'crystal' },
      }),
    );
    expect(result).toMatchObject({
      isVip: true,
      vipNameStyle: 'aurora',
      vipAvatarFrame: 'crystal',
    });
  });

  it('updateCosmetics applies only provided fields, including explicit null clears and empty dto', async () => {
    const expiresAt = new Date(Date.now() + 30 * DAY_MS);
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      vipExpiresAt: expiresAt,
    });
    prisma.user.update.mockResolvedValue({
      role: 'USER',
      vipTier: 'BASIC',
      vipExpiresAt: expiresAt,
      vipAccumulatedDays: 60,
      vipNameStyle: null,
      vipAvatarFrame: null,
      supporterVipUntil: null,
    });

    await service.updateCosmetics('u1', { vipNameStyle: 'prism' });
    expect(prisma.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { vipNameStyle: 'prism' } }),
    );

    await service.updateCosmetics('u1', {
      vipNameStyle: null,
      vipAvatarFrame: null,
    });
    expect(prisma.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { vipNameStyle: null, vipAvatarFrame: null },
      }),
    );

    await service.updateCosmetics('u1', {});
    expect(prisma.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: {} }),
    );
  });
});

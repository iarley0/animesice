import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DonationsService } from './donations.service';
import {
  dayKey,
  formatTimeLabel,
  startOfSaoPauloDay,
  startOfSaoPauloPeriod,
} from './donations.time';
import { sanitizeDonationMessage } from './donations.validation';

describe('DonationsService', () => {
  const prisma = {
    siteSetting: { findUnique: jest.fn(), upsert: jest.fn() },
    donation: {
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
    donationSnooze: { findUnique: jest.fn(), upsert: jest.fn() },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  };
  const livepix = {
    isConfigured: jest.fn(),
    createPaymentCharge: jest.fn(),
    isPaid: jest.fn(),
  };
  const config = { get: jest.fn() };
  let service: DonationsService;
  const user = {
    name: 'Pessoa',
    userName: 'pessoa',
    avatar: 'avatar',
    supporterVipUntil: null,
  };
  const row = (overrides: Record<string, unknown> = {}) => ({
    id: 'd1',
    userId: 'u1',
    status: 'PAID',
    amountCents: 1000,
    message: 'apoio',
    anonymous: false,
    nameHidden: false,
    messageHidden: false,
    vipDays: 4,
    reference: 'private-reference',
    checkoutUrl: 'https://private.test',
    idempotencyKey: 'private-key',
    expiresAt: null,
    confirmedAt: new Date('2026-12-13T23:30:00Z'),
    createdAt: new Date('2026-12-13T22:00:00Z'),
    user,
    ...overrides,
  });
  const txMock = () => ({
    donation: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue(row({ status: 'PENDING' })),
    },
    user: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ supporterVipUntil: null }),
      update: jest.fn(),
    },
  });

  beforeEach(() => {
    jest.resetAllMocks();
    service = new DonationsService(
      prisma as unknown as import('@/prisma/prisma.service').PrismaService,
      livepix as unknown as import('@/billing/livepix.service').LivePixService,
      config as unknown as import('@nestjs/config').ConfigService,
    );
    prisma.siteSetting.findUnique.mockResolvedValue(null);
    livepix.isConfigured.mockReturnValue(true);
    prisma.donation.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.donation.findUnique.mockResolvedValue(null);
    prisma.donationSnooze.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );
  });

  it.each([true, false])(
    'includes livePixAvailable=%s and valid default snooze',
    async (available) => {
      livepix.isConfigured.mockReturnValue(available);
      const modal = await service.getModalData(undefined, 'anon-key');
      expect(modal.config.livePixAvailable).toBe(available);
      expect(modal.snooze).toEqual(
        expect.objectContaining({
          count: 0,
          limit: 100,
          remaining: 100,
          snoozedUntil: null,
          isSnoozed: false,
        }),
      );
      expect(typeof modal.snooze.dayKey).toBe('string');
    },
  );

  it('returns latest timestamps in ISO and Sao Paulo HH:mm without private fields', async () => {
    prisma.donation.findMany.mockResolvedValue([
      row({
        reference: 'secret',
        idempotencyKey: 'secret-key',
        userId: 'internal-user',
      }),
    ]);
    const result = await service.getModalData('u1', 'user:u1');
    expect(result.latest[0]).toMatchObject({
      confirmedAt: '2026-12-13T23:30:00.000Z',
      timeLabel: '20:30',
    });
    expect(result.latest[0]).not.toHaveProperty('email');
    for (const key of [
      'reference',
      'checkoutUrl',
      'idempotencyKey',
      'userId',
      'supporterVipUntil',
    ])
      expect(result.latest[0]).not.toHaveProperty(key);
  });

  it.each([
    [
      { anonymous: true },
      { displayName: 'Anônimo', userName: null, avatar: null, isVip: false },
    ],
    [
      { nameHidden: true },
      { displayName: 'Anônimo', userName: null, avatar: null, isVip: false },
    ],
    [{ messageHidden: true }, { message: null }],
  ])(
    'masks latest fields according to moderation %o',
    async (overrides, expected) => {
      prisma.donation.findMany.mockResolvedValue([
        row({
          ...overrides,
          user: { ...user, supporterVipUntil: new Date(Date.now() + 86400000) },
        }),
      ]);
      expect((await service.getModalData()).latest[0]).toMatchObject(expected);
    },
  );

  it('uses VIP expiry rather than public name as the VIP indicator', async () => {
    prisma.donation.findMany.mockResolvedValue([
      row({
        id: 'expired',
        user: { ...user, supporterVipUntil: new Date(Date.now() - 1) },
      }),
      row({
        id: 'active',
        user: { ...user, supporterVipUntil: new Date(Date.now() + 86400000) },
      }),
    ]);
    expect((await service.getModalData()).latest.map((x) => x.isVip)).toEqual([
      false,
      true,
    ]);
  });

  it('groups leaderboards by user and visibility, sums totals, filters messages and sorts ties', async () => {
    const paid = [
      row({
        id: 'public1',
        amountCents: 500,
        confirmedAt: new Date('2026-12-13T10:00:00Z'),
        message: 'antiga',
      }),
      row({
        id: 'public2',
        amountCents: 500,
        confirmedAt: new Date('2026-12-13T11:00:00Z'),
        message: '   ',
      }),
      row({
        id: 'anonymous1',
        amountCents: 900,
        anonymous: true,
        confirmedAt: new Date('2026-12-13T09:00:00Z'),
        message: 'oculta pelo anonimato?',
      }),
      row({
        id: 'anonymous2',
        userId: 'u2',
        amountCents: 900,
        anonymous: true,
        confirmedAt: new Date('2026-12-13T08:00:00Z'),
        messageHidden: true,
        message: 'nao mostrar',
      }),
    ];
    prisma.donation.findMany.mockResolvedValue(paid);
    prisma.$queryRaw.mockResolvedValue([
      {
        userId: 'u1',
        isPrivate: false,
        totalAmountCents: 1000,
        donationCount: 2,
        latestConfirmedAt: new Date('2026-12-13T11:00:00Z'),
        latestMessage: 'antiga',
      },
      {
        userId: 'u1',
        isPrivate: true,
        totalAmountCents: 900,
        donationCount: 1,
        latestConfirmedAt: new Date('2026-12-13T09:00:00Z'),
        latestMessage: 'oculta pelo anonimato?',
      },
      {
        userId: 'u2',
        isPrivate: true,
        totalAmountCents: 900,
        donationCount: 1,
        latestConfirmedAt: new Date('2026-12-13T08:00:00Z'),
        latestMessage: null,
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', ...user },
      { id: 'u2', ...user },
    ]);
    const result = await service.getModalData();
    expect(result.topDay.map((x) => x.rank)).toEqual([1, 2, 3]);
    expect(result.topDay.map((x) => x.totalAmountCents)).toEqual([
      1000, 900, 900,
    ]);
    expect(result.topDay[0]).toMatchObject({
      donationCount: 2,
      latestMessage: 'antiga',
    });
    expect(result.topDay[1]).toMatchObject({
      displayName: 'Anônimo',
      userName: null,
      avatar: null,
      isVip: false,
    });
    expect(result.topDay[1]?.latestMessage).toBe('oculta pelo anonimato?');
  });

  it('binds leaderboard date and limit as SQL parameters', async () => {
    prisma.$queryRaw.mockResolvedValue([]);
    await service.getModalData();
    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query).toHaveProperty('values');
    expect(query.values).toContain(3);
    expect(query.values.some((value) => value instanceof Date)).toBe(true);
    expect(query.strings.join('?')).toContain('GROUP BY');
  });

  it('limits overview leaderboards to 10 and exposes the five expected period keys', async () => {
    prisma.donation.findMany.mockResolvedValue(
      Array.from({ length: 15 }, (_, index) => row({ id: `d${index}` })),
    );
    prisma.$queryRaw.mockResolvedValue(
      Array.from({ length: 10 }, (_, index) => ({
        userId: `u${index}`,
        isPrivate: false,
        totalAmountCents: 1000 - index,
        donationCount: 1,
        latestConfirmedAt: new Date(),
        latestMessage: null,
      })),
    );
    prisma.user.findMany.mockResolvedValue(
      Array.from({ length: 10 }, (_, index) => ({ id: `u${index}`, ...user })),
    );
    const overview = await service.getOverview();
    expect(Object.keys(overview.leaderboards)).toEqual([
      'week',
      'month',
      'year',
    ]);
    expect(prisma.donation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 15 }),
    );
    expect(overview.leaderboards.week).toHaveLength(10);
    expect(overview.leaderboards.month).toHaveLength(10);
    expect(overview.leaderboards.year).toHaveLength(10);
    expect(overview.latest).toHaveLength(15);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.strings.join('?')).toContain('WITH leaderboard AS');
    expect(query.strings.join('?')).toContain(
      '(m."anonymous" OR m."nameHidden") = leaderboard."isPrivate"',
    );
    expect(query.strings.join('?')).toContain(
      'GROUP BY d."userId", (d."anonymous" OR d."nameHidden")',
    );
  });

  it('uses a non-null donor label when public name and username are missing', async () => {
    prisma.$queryRaw.mockResolvedValue([
      {
        userId: 'u1',
        isPrivate: false,
        totalAmountCents: 500,
        donationCount: 1,
        latestConfirmedAt: new Date(),
        latestMessage: null,
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        name: null,
        userName: null,
        avatar: null,
        supporterVipUntil: null,
      },
    ]);
    const modal = await service.getModalData();
    expect(modal.topDay[0]?.displayName).toBe('Apoiador');
  });

  it('calculates Sao Paulo day, Monday week (including Sunday), month and year boundaries', () => {
    const afterUtcMidnight = new Date('2026-12-14T01:30:00.000Z');
    expect(dayKey(afterUtcMidnight)).toBe('2026-12-13');
    expect(formatTimeLabel(afterUtcMidnight)).toBe('22:30');
    expect(startOfSaoPauloDay(afterUtcMidnight).toISOString()).toBe(
      '2026-12-13T03:00:00.000Z',
    );
    const sunday = new Date('2026-12-14T01:30:00.000Z'); // Sunday 22:30 in Sao Paulo.
    expect(startOfSaoPauloPeriod(sunday, 'week').toISOString()).toBe(
      '2026-12-07T03:00:00.000Z',
    );
    expect(startOfSaoPauloPeriod(afterUtcMidnight, 'month').toISOString()).toBe(
      '2026-12-01T03:00:00.000Z',
    );
    expect(startOfSaoPauloPeriod(afterUtcMidnight, 'year').toISOString()).toBe(
      '2026-01-01T03:00:00.000Z',
    );
  });

  it('uses the historical Sao Paulo DST offset instead of a fixed UTC offset', () => {
    expect(
      startOfSaoPauloDay(new Date('2018-12-14T12:00:00.000Z')).toISOString(),
    ).toBe('2018-12-14T02:00:00.000Z');
    expect(
      startOfSaoPauloDay(new Date('2018-07-14T12:00:00.000Z')).toISOString(),
    ).toBe('2018-07-14T03:00:00.000Z');
  });

  it('applies snooze and stops at the daily limit', async () => {
    const future = new Date(Date.now() + 10 * 60000);
    prisma.donationSnooze.upsert.mockResolvedValue({
      count: 1,
      snoozedUntil: future,
    });
    expect(await service.applySnooze('user:u1')).toMatchObject({
      applied: true,
      snooze: { remaining: 99, isSnoozed: true },
    });
    prisma.donationSnooze.findUnique.mockResolvedValue({
      count: 100,
      snoozedUntil: future,
    });
    expect(await service.applySnooze('user:u1')).toMatchObject({
      applied: false,
      snooze: { count: 100, remaining: 0, isSnoozed: true },
    });
    expect(prisma.donationSnooze.upsert).toHaveBeenCalledTimes(1);
  });

  it('runs snooze changes in a serializable transaction and retries P2034', async () => {
    prisma.donationSnooze.upsert.mockResolvedValue({
      count: 1,
      snoozedUntil: new Date(Date.now() + 600000),
    });
    const serialization = new Prisma.PrismaClientKnownRequestError('retry', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prisma.$transaction
      .mockRejectedValueOnce(serialization)
      .mockImplementationOnce(
        async (callback: (tx: typeof prisma) => unknown) => callback(prisma),
      );
    await expect(service.applySnooze('user:u1')).resolves.toMatchObject({
      applied: true,
      snooze: { count: 1 },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenLastCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  });

  it('rejects unavailable checkout without inserting', async () => {
    livepix.isConfigured.mockReturnValue(false);
    await expect(
      service.createCheckout('u1', { amountCents: 500, idempotencyKey: 'k' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.donation.create).not.toHaveBeenCalled();
  });

  it.each([499, 50001, 500.5])(
    'rejects checkout amount %s',
    async (amountCents) => {
      await expect(
        service.createCheckout('u1', { amountCents, idempotencyKey: 'k' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rejects unsafe messages and accepts trimmed clean messages up to 60 chars', () => {
    for (const message of [
      '<b>oi</b>',
      '<script>alert(1)</script>',
      'https://example.com',
      'www.example.com',
      'discord.gg/abc',
      't.me/x',
      'site.com.br',
      'x'.repeat(61),
    ])
      expect(() => sanitizeDonationMessage(message)).toThrow(
        BadRequestException,
      );
    expect(sanitizeDonationMessage(` ${'x'.repeat(60)} `)).toBe('x'.repeat(60));
  });

  it('returns existing idempotent checkout and rejects divergent payload as conflict', async () => {
    prisma.donation.findUnique.mockResolvedValue(
      row({
        status: 'PENDING',
        amountCents: 500,
        message: null,
        anonymous: false,
      }),
    );
    await expect(
      service.createCheckout('u1', { amountCents: 500, idempotencyKey: 'k' }),
    ).resolves.toMatchObject({ id: 'd1' });
    expect(prisma.donation.create).not.toHaveBeenCalled();
    await expect(
      service.createCheckout('u1', { amountCents: 1000, idempotencyKey: 'k' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recovers an idempotency race after P2002 by rereading the matching checkout', async () => {
    const existing = row({
      status: 'PENDING',
      amountCents: 500,
      message: null,
      anonymous: false,
    });
    const uniqueError = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    prisma.donation.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    prisma.donation.create.mockRejectedValue(uniqueError);
    await expect(
      service.createCheckout('u1', { amountCents: 500, idempotencyKey: 'k' }),
    ).resolves.toMatchObject({ id: 'd1' });
    expect(livepix.createPaymentCharge).not.toHaveBeenCalled();
  });

  it('conflicts when an idempotent checkout exists without a checkout URL yet', async () => {
    prisma.donation.findUnique.mockResolvedValue(
      row({
        status: 'PENDING',
        amountCents: 500,
        message: null,
        checkoutUrl: null,
      }),
    );
    await expect(
      service.createCheckout('u1', { amountCents: 500, idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('returns 409 when a concurrent idempotency winner still has no checkout URL', async () => {
    const concurrent = row({
      status: 'PENDING',
      amountCents: 500,
      message: null,
      checkoutUrl: null,
    });
    const uniqueError = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    prisma.donation.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(concurrent);
    prisma.donation.create.mockRejectedValue(uniqueError);
    await expect(
      service.createCheckout('u1', { amountCents: 500, idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('creates checkout with the configured VIP days and a response free of internal identifiers', async () => {
    const created = row({
      id: 'new',
      status: 'PENDING',
      amountCents: 500,
      message: null,
      vipDays: 9,
    });
    prisma.donation.create.mockResolvedValue(created);
    livepix.createPaymentCharge.mockResolvedValue({
      checkoutUrl: 'https://pay.test',
      reference: 'ref',
      status: 'PENDING',
    });
    prisma.donation.update.mockResolvedValue({
      ...created,
      checkoutUrl: 'https://pay.test',
    });
    const result = await service.createCheckout('u1', {
      amountCents: 500,
      idempotencyKey: 'key',
    });
    expect(prisma.donation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ vipDays: 4 }),
      }),
    );
    expect(result).toHaveProperty('checkoutUrl');
    for (const key of ['reference', 'idempotencyKey', 'userId'])
      expect(result).not.toHaveProperty(key);
  });

  it('enforces ownership when polling a transaction', async () => {
    prisma.donation.findFirst.mockResolvedValue(null);
    await expect(
      service.getTransactionStatus('other-user', 'tx'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('settles a pending paid transaction and returns updated VIP status', async () => {
    const pending = row({
      status: 'PENDING',
      reference: 'ref',
      expiresAt: new Date(Date.now() + 60000),
    });
    prisma.donation.findFirst.mockResolvedValue(pending);
    prisma.donation.findUniqueOrThrow.mockResolvedValue({
      ...pending,
      status: 'PAID',
    });
    prisma.user.findUnique.mockResolvedValue({
      supporterVipUntil: new Date('2027-01-01T00:00:00Z'),
    });
    livepix.isPaid.mockResolvedValue(true);
    const tx = txMock();
    prisma.$transaction.mockImplementation(
      async (callback: (t: typeof tx) => unknown) => callback(tx),
    );
    const result = await service.getTransactionStatus('u1', 'd1');
    expect(result.status).toBe('PAID');
    expect(result.supporterVipUntil).toEqual(new Date('2027-01-01T00:00:00Z'));
  });

  it('conditionally expires overdue transactions and preserves a concurrent PAID result', async () => {
    const expiredPending = row({
      status: 'PENDING',
      reference: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    prisma.donation.findFirst.mockResolvedValue(expiredPending);
    prisma.donation.updateMany.mockResolvedValue({ count: 0 });
    prisma.donation.findUniqueOrThrow.mockResolvedValue({
      ...expiredPending,
      status: 'PAID',
    });
    const result = await service.getTransactionStatus('u1', 'd1');
    expect(prisma.donation.updateMany).toHaveBeenCalledWith({
      where: { id: 'd1', status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
    expect(result.status).toBe('PAID');
  });

  it.each([undefined, '', 'wrong'])(
    'rejects webhook secret %s',
    async (secret) => {
      config.get.mockReturnValue('correct');
      await expect(service.handleWebhook(secret, {})).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );

  it('validates webhook payment before settling', async () => {
    config.get.mockReturnValue('correct');
    prisma.donation.findUnique.mockResolvedValue(
      row({ status: 'PENDING', reference: 'ref' }),
    );
    livepix.isPaid.mockResolvedValue(false);
    await service.handleWebhook('correct', { reference: 'ref' });
    expect(livepix.isPaid).toHaveBeenCalledWith('ref', 1000);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('cancels PENDING donation on early payment.reversed without touching VIP', async () => {
    config.get.mockReturnValue('correct');
    prisma.donation.findUnique.mockResolvedValue(
      row({ id: 'd-pending', status: 'PENDING', reference: 'ref-rev' }),
    );
    const tx = txMock();
    tx.donation.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      async (callback: (t: typeof tx) => unknown) => callback(tx),
    );

    await expect(
      service.handleWebhook('correct', {
        event: 'payment.reversed',
        reference: 'ref-rev',
      }),
    ).resolves.toEqual({ ok: true });
    expect(tx.donation.updateMany).toHaveBeenCalledWith({
      where: { id: 'd-pending', status: 'PENDING' },
      data: { status: 'REVERSED', reversedAt: expect.any(Date) },
    });
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('settles only once and adds VIP cumulatively from a future expiry', async () => {
    const tx = txMock();
    const vip = new Date(Date.now() + 3 * 86400000);
    tx.user.findUniqueOrThrow.mockResolvedValue({ supporterVipUntil: vip });
    prisma.$transaction.mockImplementation(
      async (callback: (t: typeof tx) => unknown) => callback(tx),
    );
    await service.settleDonation('d1');
    const updateArg = tx.user.update.mock.calls[0][0];
    expect(updateArg.data.supporterVipUntil.getTime()).toBe(
      vip.getTime() + 4 * 86400000,
    );
    tx.donation.updateMany.mockResolvedValue({ count: 0 });
    tx.donation.updateMany.mockClear();
    tx.user.update.mockClear();
    await service.settleDonation('d1');
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('starts VIP from now when the previous VIP period has expired', async () => {
    const tx = txMock();
    tx.user.findUniqueOrThrow.mockResolvedValue({
      supporterVipUntil: new Date(Date.now() - 86400000),
    });
    prisma.$transaction.mockImplementation(
      async (callback: (t: typeof tx) => unknown) => callback(tx),
    );
    const before = Date.now();
    await service.settleDonation('d1');
    const until = tx.user.update.mock.calls[0][0].data
      .supporterVipUntil as Date;
    expect(until.getTime()).toBeGreaterThanOrEqual(before + 4 * 86400000);
    expect(until.getTime()).toBeLessThanOrEqual(Date.now() + 4 * 86400000);
  });

  it('retries serializable settlement on P2034', async () => {
    const tx = txMock();
    const serialization = new Prisma.PrismaClientKnownRequestError('retry', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prisma.$transaction
      .mockRejectedValueOnce(serialization)
      .mockImplementationOnce(async (callback: (t: typeof tx) => unknown) =>
        callback(tx),
      );
    await expect(service.settleDonation('d1')).resolves.toBeUndefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('reverses paid donations and clamps VIP expiry to null', async () => {
    config.get.mockReturnValue('correct');
    prisma.donation.findUnique.mockResolvedValue(
      row({ status: 'PAID', reference: 'ref' }),
    );
    const tx = txMock();
    tx.user.findUniqueOrThrow.mockResolvedValue({
      supporterVipUntil: new Date(Date.now() + 1000),
    });
    prisma.$transaction.mockImplementation(
      async (callback: (t: typeof tx) => unknown) => callback(tx),
    );
    await service.handleWebhook('correct', {
      reference: 'ref',
      event: 'payment.reversed',
    });
    expect(tx.donation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'd1', status: 'PAID' },
        data: expect.objectContaining({ status: 'REVERSED' }),
      }),
    );
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { supporterVipUntil: null } }),
    );
  });

  it('retries serializable reversal after P2034', async () => {
    config.get.mockReturnValue('correct');
    prisma.donation.findUnique.mockResolvedValue(
      row({ status: 'PAID', reference: 'ref' }),
    );
    const tx = txMock();
    const conflict = new Prisma.PrismaClientKnownRequestError('retry', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prisma.$transaction
      .mockRejectedValueOnce(conflict)
      .mockImplementationOnce(async (callback: (t: typeof tx) => unknown) =>
        callback(tx),
      );
    await service.handleWebhook('correct', {
      reference: 'ref',
      event: 'payment.reversed',
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('returns admin summary with stable shape and zero defaults', async () => {
    prisma.donation.count.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    prisma.donation.aggregate.mockResolvedValue({
      _sum: { amountCents: null },
    });
    prisma.donation.findMany.mockResolvedValue([
      { userId: 'u1' },
      { userId: 'u2' },
    ]);
    prisma.user.count.mockResolvedValue(5);
    const summary = await service.getAdminSummary();
    expect(summary).toEqual({
      config: expect.objectContaining({ livePixAvailable: true }),
      livePixAvailable: true,
      totals: {
        confirmedCount: 2,
        confirmedAmountCents: 0,
        pendingCount: 3,
        uniqueDonors: 2,
        activeVipUsers: 5,
      },
      recentPeriod: { todayAmountCents: 0, monthAmountCents: 0 },
    });
  });

  it('searches admin records and returns only the documented list item shape', async () => {
    prisma.donation.findMany.mockResolvedValue([
      row({
        user: { id: 'u1', name: 'Pessoa', userName: 'pessoa', email: 'p@test' },
      }),
    ]);
    prisma.donation.count.mockResolvedValue(21);
    const result = await service.listAdminDonations({
      page: 2,
      limit: 10,
      search: 'pessoa',
    });
    expect(result.meta).toEqual({
      total: 21,
      page: 2,
      limit: 10,
      totalPages: 3,
    });
    expect(result.data[0]?.user).toEqual({
      id: 'u1',
      name: 'Pessoa',
      userName: 'pessoa',
      email: 'p@test',
    });
    for (const key of ['reference', 'checkoutUrl', 'idempotencyKey', 'userId'])
      expect(result.data[0]).not.toHaveProperty(key);
    expect(prisma.donation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ OR: expect.any(Array) }),
      }),
    );
  });

  it('validates config and returns moderated records including user', async () => {
    await expect(
      service.updateAdminConfig({ minAmountCents: 60000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.donation.findUnique.mockResolvedValue(row());
    prisma.donation.update.mockResolvedValue(
      row({
        messageHidden: true,
        nameHidden: true,
        user: { id: 'u1', name: 'Pessoa', userName: 'pessoa', email: 'p@test' },
      }),
    );
    const moderated = await service.moderateDonation('d1', {
      messageHidden: true,
      nameHidden: true,
    });
    expect(moderated).toMatchObject({
      messageHidden: true,
      nameHidden: true,
      user: { id: 'u1', email: 'p@test' },
    });
  });

  it('marks modal isVip=true when user has active paid VIP', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'USER',
      vipTier: 'BASIC',
      vipExpiresAt: new Date(Date.now() + 86_400_000),
      vipAccumulatedDays: 30,
      supporterVipUntil: null,
    });
    const modal = await service.getModalData('u1', 'user:u1');
    expect(modal.isVip).toBe(true);
  });
});

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, SeasonStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { SeasonsService } from '@/seasons/seasons.service';
import {
  getNextQuarterCode,
  getQuarterBounds,
  getSeasonTier,
  getTierCosmetics,
} from '@/seasons/xp-rules';

function makeMockPrisma() {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    season: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    xpLedger: {
      findUnique: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
      create: jest.fn(),
    },
    userSeasonProgress: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    userLegacyBadge: {
      upsert: jest.fn(),
    },
  };

  const prisma = {
    season: tx.season,
    userSeasonProgress: tx.userSeasonProgress,
    userLegacyBadge: {
      findMany: jest.fn(),
    },
    privacySettings: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
  };

  return { prisma, tx };
}

describe('SeasonsService', () => {
  it('returns transparent public rules', () => {
    const { prisma } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);
    const rules = service.getPublicRules();
    expect(rules.actions.length).toBe(6);
    expect(rules.categoryDailyCaps.CATALOG).toBe(100);
    expect(rules.antiCheat.ledgerImmutable).toBe(true);
  });

  it('rejects ineligible actions', async () => {
    const { prisma } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'FakeFarmAction',
      source: 's1',
    });
    expect(result).toEqual({
      awarded: false,
      reason: 'INELIGIBLE_ACTION',
      points: 0,
    });
  });

  it('prevents replay/duplicate source farming', async () => {
    const { prisma, tx } = makeMockPrisma();
    tx.season.findFirst.mockResolvedValue({
      id: 's-active',
      code: '2026-T4',
      status: SeasonStatus.ACTIVE,
    });
    tx.xpLedger.findUnique.mockResolvedValue({ id: 'ledger-1' });

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'Rating',
      source: 'anime-1',
    });
    expect(result.awarded).toBe(false);
    expect(result.reason).toBe('DUPLICATE_SOURCE');
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.xpLedger.create).not.toHaveBeenCalled();
  });

  it('enforces action daily cap', async () => {
    const { prisma, tx } = makeMockPrisma();
    tx.season.findFirst.mockResolvedValue({
      id: 's-active',
      code: '2026-T4',
      status: SeasonStatus.ACTIVE,
    });
    tx.xpLedger.findUnique.mockResolvedValue(null);
    tx.xpLedger.count.mockResolvedValue(10); // Rating dailyActionCap is 10

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'Rating',
      source: 'anime-11',
    });
    expect(result.awarded).toBe(false);
    expect(result.reason).toBe('ACTION_DAILY_CAP_REACHED');
    expect(tx.xpLedger.create).not.toHaveBeenCalled();
  });

  it('enforces category daily cap', async () => {
    const { prisma, tx } = makeMockPrisma();
    tx.season.findFirst.mockResolvedValue({
      id: 's-active',
      code: '2026-T4',
      status: SeasonStatus.ACTIVE,
    });
    tx.xpLedger.findUnique.mockResolvedValue(null);
    tx.xpLedger.count.mockResolvedValue(0);
    tx.xpLedger.aggregate.mockResolvedValue({ _sum: { points: 96 } }); // 96 + 5 > 100

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'Rating',
      source: 'anime-2',
    });
    expect(result.awarded).toBe(false);
    expect(result.reason).toBe('CATEGORY_DAILY_CAP_REACHED');
    expect(tx.xpLedger.create).not.toHaveBeenCalled();
  });

  it('awards XP, appends ledger, and updates season progress tier from ledger aggregate', async () => {
    const { prisma, tx } = makeMockPrisma();
    tx.season.findFirst.mockResolvedValue({
      id: 's-active',
      code: '2026-T4',
      status: SeasonStatus.ACTIVE,
    });
    tx.xpLedger.findUnique.mockResolvedValue(null);
    tx.xpLedger.count.mockResolvedValue(1);
    tx.xpLedger.aggregate
      .mockResolvedValueOnce({ _sum: { points: 10 } })
      .mockResolvedValueOnce({ _sum: { points: 205 }, _count: { _all: 11 } });
    tx.xpLedger.create.mockResolvedValue({ id: 'ledger-2' });
    tx.userSeasonProgress.upsert.mockResolvedValue({});

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'CommunityList',
      source: 'minha lista',
    });
    expect(result.awarded).toBe(true);
    expect(result.points).toBe(10);
    expect(result.progress).toEqual({
      xp: 205,
      level: 3,
      tier: 'Safira',
      actionsCount: 11,
    });
    expect(tx.xpLedger.create).toHaveBeenCalledTimes(1);
  });

  it('closes active season idempotently using conditional updateMany', async () => {
    const { prisma, tx } = makeMockPrisma();
    const activeSeason = {
      id: 's1',
      code: '2026-T4',
      name: 'Temporada 2026 T4',
      status: SeasonStatus.ACTIVE,
    };
    const closedSeason = { ...activeSeason, status: SeasonStatus.CLOSED };
    const nextSeason = {
      id: 's2',
      code: '2027-T1',
      name: 'Temporada 2027-T1',
      status: SeasonStatus.ACTIVE,
    };

    tx.season.findFirst.mockResolvedValueOnce(activeSeason);
    tx.season.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.season.findUniqueOrThrow.mockResolvedValueOnce(closedSeason);
    tx.userSeasonProgress.findMany.mockResolvedValueOnce([
      { userId: 'u1', xp: 520 },
      { userId: 'u2', xp: 120 },
    ]);
    tx.userSeasonProgress.update.mockResolvedValue({});
    tx.userLegacyBadge.upsert.mockResolvedValue({ id: 'b1' });
    tx.season.findUnique.mockResolvedValueOnce(null);
    tx.season.create.mockResolvedValueOnce(nextSeason);

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const first = await service.closeActiveSeason({ closedById: 'admin-1' });
    expect(first.alreadyClosed).toBe(false);
    expect(first.snapshotsUpdated).toBe(2);
    expect(first.badgesAwarded).toBe(2);
    expect(first.nextSeason?.code).toBe('2027-T1');

    // Concurrent/second call losing updateMany claim returns alreadyClosed
    tx.season.findUnique.mockResolvedValueOnce(activeSeason);
    tx.season.updateMany.mockResolvedValueOnce({ count: 0 });
    tx.season.findUnique.mockResolvedValueOnce(closedSeason);
    tx.season.findFirst.mockResolvedValueOnce(nextSeason);
    const second = await service.closeActiveSeason({ seasonCode: '2026-T4' });
    expect(second.alreadyClosed).toBe(true);
    expect(second.snapshotsUpdated).toBe(0);
    expect(second.badgesAwarded).toBe(0);
  });

  it('covers getActiveSeasonHighlight variants', async () => {
    const { prisma } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);

    prisma.season.findFirst.mockResolvedValueOnce(null);
    expect(await service.getActiveSeasonHighlight()).toEqual({
      season: null,
      progress: null,
    });

    const active = {
      id: 's1',
      code: '2026-T4',
      name: 'T4',
      theme: 'Aurora',
      status: SeasonStatus.ACTIVE,
      startsAt: new Date(),
      endsAt: new Date(),
    };
    prisma.season.findFirst.mockResolvedValueOnce(active);
    const guest = await service.getActiveSeasonHighlight();
    expect(guest.progress).toBeNull();
    expect(guest.season?.code).toBe('2026-T4');

    prisma.season.findFirst.mockResolvedValueOnce(active);
    prisma.userSeasonProgress.findUnique.mockResolvedValueOnce(null);
    const emptyUser = await service.getActiveSeasonHighlight('u1');
    expect(emptyUser.progress?.xp).toBe(0);
    expect(emptyUser.progress?.tier).toBe('Cristal');

    prisma.season.findFirst.mockResolvedValueOnce(active);
    prisma.userSeasonProgress.findUnique.mockResolvedValueOnce({
      xp: 250,
      level: 3,
      tier: 'Safira',
      rankPosition: 2,
      actionsCount: 15,
      updatedAt: new Date(),
    });
    const withProgress = await service.getActiveSeasonHighlight('u1');
    expect(withProgress.progress?.xp).toBe(250);
  });

  it('covers getUserLegacyHistory privacy and owner access', async () => {
    const { prisma } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);

    prisma.privacySettings.findUnique.mockResolvedValueOnce({
      profilePublic: false,
    });
    await expect(service.getUserLegacyHistory('u1', 'other')).rejects.toThrow(
      NotFoundException,
    );

    prisma.userLegacyBadge.findMany.mockResolvedValueOnce([]);
    prisma.userSeasonProgress.findMany.mockResolvedValueOnce([]);
    const ownerRes = await service.getUserLegacyHistory('u1', 'u1');
    expect(ownerRes).toEqual({ userId: 'u1', badges: [], seasons: [] });

    prisma.privacySettings.findUnique.mockResolvedValueOnce({
      profilePublic: true,
    });
    prisma.userLegacyBadge.findMany.mockResolvedValueOnce([]);
    prisma.userSeasonProgress.findMany.mockResolvedValueOnce([]);
    const pubRes = await service.getUserLegacyHistory('u1', 'other');
    expect(pubRes.userId).toBe('u1');
  });

  it('covers awardXp edge cases: invalid source, no season, P2002 race', async () => {
    const { prisma, tx } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);

    expect(
      await service.awardXp({ userId: 'u1', action: 'Rating', source: '   ' }),
    ).toEqual({ awarded: false, reason: 'INVALID_SOURCE', points: 0 });

    tx.season.findFirst.mockResolvedValueOnce(null);
    expect(
      await service.awardXp({ userId: 'u1', action: 'Rating', source: 'a1' }),
    ).toEqual({ awarded: false, reason: 'NO_ACTIVE_SEASON', points: 0 });

    prisma.$transaction.mockImplementationOnce(() => {
      throw new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: '7.10.1',
      });
    });
    expect(
      await service.awardXp({ userId: 'u1', action: 'Rating', source: 'a2' }),
    ).toEqual({ awarded: false, reason: 'DUPLICATE_SOURCE', points: 0 });
  });

  it('covers closeActiveSeason missing target and already closed status', async () => {
    const { prisma, tx } = makeMockPrisma();
    const service = new SeasonsService(prisma as unknown as PrismaService);

    tx.season.findFirst.mockResolvedValueOnce(null);
    await expect(service.closeActiveSeason()).rejects.toThrow(
      BadRequestException,
    );

    tx.season.findUnique.mockResolvedValueOnce({
      id: 's1',
      code: 'custom-code',
      status: SeasonStatus.CLOSED,
    });
    tx.season.findFirst.mockResolvedValueOnce(null);
    const closed = await service.closeActiveSeason({
      seasonCode: 'custom-code',
    });
    expect(closed.alreadyClosed).toBe(true);
  });

  it('covers xp-rules helpers', () => {
    expect(getSeasonTier(0)).toBe('Cristal');
    expect(getSeasonTier(200)).toBe('Safira');
    expect(getSeasonTier(500)).toBe('Aurora');
    expect(getSeasonTier(1100)).toBe('Lendário');
    expect(getTierCosmetics('Lendário').cosmeticStyle).toBe('prism');
    expect(getNextQuarterCode('2026-T4')).toBe('2027-T1');
    expect(getNextQuarterCode('invalid')).toMatch(/^20\d\d-T[1-4]$/);
    expect(() => getQuarterBounds('invalid')).toThrow();
  });
});

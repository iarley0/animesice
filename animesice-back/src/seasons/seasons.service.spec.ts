import { SeasonStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { SeasonsService } from '@/seasons/seasons.service';

function makeMockPrisma() {
  const tx = {
    season: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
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
    expect(rules.actions.length).toBeGreaterThanOrEqual(5);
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
    tx.xpLedger.aggregate.mockResolvedValue({ _sum: { points: 90 } }); // 90 + 20 > 100

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'UserAnimeList',
      source: 'anime-2',
    });
    expect(result.awarded).toBe(false);
    expect(result.reason).toBe('CATEGORY_DAILY_CAP_REACHED');
    expect(tx.xpLedger.create).not.toHaveBeenCalled();
  });

  it('awards XP, appends ledger, and updates season progress tier', async () => {
    const { prisma, tx } = makeMockPrisma();
    tx.season.findFirst.mockResolvedValue({
      id: 's-active',
      code: '2026-T4',
      status: SeasonStatus.ACTIVE,
    });
    tx.xpLedger.findUnique.mockResolvedValue(null);
    tx.xpLedger.count.mockResolvedValue(1);
    tx.xpLedger.aggregate.mockResolvedValue({ _sum: { points: 20 } });
    tx.xpLedger.create.mockResolvedValue({ id: 'ledger-2' });
    tx.userSeasonProgress.findUnique.mockResolvedValue({
      xp: 185,
      actionsCount: 10,
    });
    tx.userSeasonProgress.upsert.mockResolvedValue({});

    const service = new SeasonsService(prisma as unknown as PrismaService);
    const result = await service.awardXp({
      userId: 'u1',
      action: 'UserAnimeList',
      source: 'anime-5',
    });
    expect(result.awarded).toBe(true);
    expect(result.points).toBe(20);
    expect(result.progress).toEqual({
      xp: 205,
      level: 3,
      tier: 'Safira',
      actionsCount: 11,
    });
    expect(tx.xpLedger.create).toHaveBeenCalledTimes(1);
  });

  it('closes active season idempotently and awards legacy badges', async () => {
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
    tx.season.update.mockResolvedValueOnce(closedSeason);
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

    // Second call on already-closed season
    tx.season.findUnique.mockResolvedValueOnce(closedSeason);
    tx.season.findFirst.mockResolvedValueOnce(nextSeason);
    const second = await service.closeActiveSeason({ seasonCode: '2026-T4' });
    expect(second.alreadyClosed).toBe(true);
    expect(second.snapshotsUpdated).toBe(0);
    expect(second.badgesAwarded).toBe(0);
  });
});

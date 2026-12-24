import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  getSeasonalEventKey,
  SeasonalEventsService,
} from '@/seasonal-events/seasonal-events.service';

describe('SeasonalEventsService', () => {
  const config = {
    seasons: {
      verao: {
        title: 'Verão',
        featuredListSlugs: ['lista-oficial'],
        categories: [
          {
            key: 'melhor',
            label: 'Melhor anime',
            options: [{ key: 'a', label: 'Anime A' }],
          },
        ],
        rewardCosmeticKeys: ['TORII_FRAME'],
      },
      outono: { title: 'Outono', categories: [] },
      inverno: { title: 'Inverno', categories: [] },
      primavera: { title: 'Primavera', categories: [] },
    },
  };
  const prisma = {
    gachaConfig: { findUnique: jest.fn().mockResolvedValue({ value: config }) },
    communityList: {
      findMany: jest.fn().mockResolvedValue([{ slug: 'lista-oficial' }]),
    },
    gachaCardBack: {
      findMany: jest.fn().mockResolvedValue([{ key: 'TORII_FRAME' }]),
    },
    user: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    seasonalEventVote: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
    },
    seasonalCosmeticUnlock: {
      findMany: jest.fn().mockResolvedValue([]),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const service = new SeasonalEventsService(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('keeps December and January in the same summer event key', () => {
    expect(getSeasonalEventKey(new Date('2026-12-31T23:00:00Z')).eventKey).toBe(
      '2027-verao',
    );
    expect(getSeasonalEventKey(new Date('2027-01-01T01:00:00Z')).eventKey).toBe(
      '2027-verao',
    );
  });

  it('returns only configured public Listas and the active season categories', async () => {
    const result = await service.getCurrent('user-1');
    expect(result.featuredLists).toEqual([{ slug: 'lista-oficial' }]);
    expect(result.categories[0]?.votes[0]).toMatchObject({
      key: 'a',
      count: 0,
    });
  });

  it('rejects an option outside the configured category', async () => {
    await expect(
      service.vote('user-1', 'melhor', 'invalid'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.seasonalEventVote.create).not.toHaveBeenCalled();
  });

  it('rejects a second vote for the same user and category', async () => {
    prisma.seasonalEventVote.findMany.mockResolvedValueOnce([
      { category: 'melhor', optionKey: 'a' },
    ]);
    await expect(service.vote('user-1', 'melhor', 'a')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.seasonalEventVote.create).not.toHaveBeenCalled();
  });
});

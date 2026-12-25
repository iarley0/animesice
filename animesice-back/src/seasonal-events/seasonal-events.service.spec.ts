import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  getSeasonalEventKey,
  sanitizeCampaignHref,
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

  it('resolves all four seasonal event keys', () => {
    expect(getSeasonalEventKey(new Date('2026-04-01T00:00:00Z'))).toEqual({
      season: 'outono',
      eventKey: '2026-outono',
    });
    expect(getSeasonalEventKey(new Date('2026-07-01T00:00:00Z'))).toEqual({
      season: 'inverno',
      eventKey: '2026-inverno',
    });
    expect(getSeasonalEventKey(new Date('2026-10-01T00:00:00Z'))).toEqual({
      season: 'primavera',
      eventKey: '2026-primavera',
    });
  });

  it('validates campaign href strictly', () => {
    expect(sanitizeCampaignHref('/eventos/verao')).toBe('/eventos/verao');
    expect(sanitizeCampaignHref('https://animesice.com/evento')).toBe(
      'https://animesice.com/evento',
    );
    expect(sanitizeCampaignHref('//evil.com/phish')).toBe('');
    expect(sanitizeCampaignHref('/\\evil.com')).toBe('');
    expect(sanitizeCampaignHref('http://insecure.example')).toBe('');
    expect(sanitizeCampaignHref('javascript:alert(1)')).toBe('');
    expect(
      sanitizeCampaignHref('data:text/html,<script>alert(1)</script>'),
    ).toBe('');
    expect(sanitizeCampaignHref('not a valid url')).toBe('');
    expect(sanitizeCampaignHref('/bad\npath')).toBe('');
    expect(sanitizeCampaignHref(null)).toBe('');
  });

  it('sanitizes campaign.href in getCurrent and handles anonymous user and empty config', async () => {
    prisma.gachaConfig.findUnique.mockResolvedValueOnce({
      value: {
        ...config,
        campaign: {
          enabled: true,
          title: 'Campanha',
          description: 'Desc',
          ctaLabel: 'Ver',
          href: 'javascript:alert(1)',
          animeSlug: 'anime-1',
        },
      },
    });
    const res = await service.getCurrent();
    expect(res.campaign.href).toBe('');
    expect(res.campaign.enabled).toBe(true);

    prisma.gachaConfig.findUnique.mockResolvedValueOnce(null);
    const empty = await service.getCurrent();
    expect(empty.featuredLists).toEqual([]);
    expect(empty.categories).toEqual([]);
    expect(empty.availableCosmetics).toEqual([]);
    expect(empty.theme).toBe('torii-night');
  });

  it('persists vote, unlocks cosmetics, and maps P2002 race conflicts', async () => {
    prisma.seasonalEventVote.create.mockResolvedValueOnce({});
    const res = await service.vote('user-1', 'melhor', 'a');
    expect(prisma.seasonalEventVote.create).toHaveBeenCalled();
    expect(prisma.seasonalCosmeticUnlock.createMany).toHaveBeenCalled();
    expect(prisma.user.updateMany).toHaveBeenCalled();
    expect(res.eventKey).toBeDefined();

    prisma.seasonalEventVote.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.vote('user-1', 'melhor', 'a')).rejects.toBeInstanceOf(
      ConflictException,
    );

    prisma.seasonalEventVote.create.mockRejectedValueOnce(new Error('boom'));
    await expect(service.vote('user-1', 'melhor', 'a')).rejects.toThrow('boom');
  });
});

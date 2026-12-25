import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AnimeClubsService } from '@/anime-clubs/anime-clubs.service';
import { SeasonalEventsService } from '@/seasonal-events/seasonal-events.service';
import { RoomService } from '@/room/room.service';
import { getPrismaService } from './setup/e2e.setup';

describe('Seasonal events & anime clubs (e2e)', () => {
  let prisma: ReturnType<typeof getPrismaService>;
  const suffix = crypto.randomUUID().slice(0, 8);
  const userId = `season-club-${suffix}`;
  const userName = `season_club_${suffix}`;
  const configKey = 'event-theme';
  let originalConfig: Prisma.JsonValue | null = null;
  let season: 'verao' | 'outono' | 'inverno' | 'primavera';

  beforeAll(async () => {
    prisma = getPrismaService();
    const month = new Date().getUTCMonth() + 1;
    season =
      month === 12 || month <= 2
        ? 'verao'
        : month <= 5
          ? 'outono'
          : month <= 8
            ? 'inverno'
            : 'primavera';
    const current = await prisma.gachaConfig.findUnique({
      where: { key: configKey },
      select: { value: true },
    });
    originalConfig = current?.value ?? null;
    await prisma.user.create({
      data: {
        id: userId,
        email: `${userName}@test.local`,
        userName,
        password: 'hashed-placeholder',
        isVerified: true,
      },
    });
  });

  afterAll(async () => {
    await prisma.animeClub.deleteMany({ where: { ownerId: userId } });
    await prisma.room.deleteMany({ where: { creatorId: userId } });
    await prisma.communityList.deleteMany({ where: { ownerId: userId } });
    await prisma.seasonalCosmeticUnlock.deleteMany({ where: { userId } });
    await prisma.gachaCardBack.deleteMany({ where: { key: 'E2E_TORII' } });
    await prisma.seasonalEventVote.deleteMany({ where: { userId } });
    await prisma.gachaConfig.deleteMany({ where: { key: configKey } });
    if (originalConfig !== null) {
      await prisma.gachaConfig.create({
        data: {
          key: configKey,
          value: originalConfig,
          label: 'Eventos sazonais',
          group: 'eventos',
        },
      });
    }
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it('registers seasonal exclusive card backs and assigns one per station', async () => {
    const keys = [
      'BACK_TORII_SOLAR',
      'BACK_TORII_EMBER',
      'BACK_TORII_FROST',
      'BACK_TORII_BLOOM',
    ];
    const rewards = await prisma.gachaCardBack.findMany({
      where: {
        key: { in: keys },
        status: 'PUBLISHED',
        isSeasonalExclusive: true,
      },
      select: { key: true, type: true },
    });
    expect(rewards).toHaveLength(4);
    expect(rewards.every((reward) => reward.type === 'BACK')).toBe(true);
    const config = await prisma.gachaConfig.findUnique({
      where: { key: configKey },
      select: { value: true },
    });
    expect(config?.value).toMatchObject({
      seasons: {
        verao: { rewardCosmeticKeys: ['BACK_TORII_SOLAR'] },
        outono: { rewardCosmeticKeys: ['BACK_TORII_EMBER'] },
        inverno: { rewardCosmeticKeys: ['BACK_TORII_FROST'] },
        primavera: { rewardCosmeticKeys: ['BACK_TORII_BLOOM'] },
      },
    });
  });

  it('accepts one vote per category and unlocks configured cosmetics', async () => {
    const seasons: Record<string, unknown> = Object.fromEntries(
      ['verao', 'outono', 'inverno', 'primavera'].map((key) => [
        key,
        {
          title: key,
          categories: [],
          featuredListSlugs: [],
          rewardCosmeticKeys: [],
        },
      ]),
    );
    seasons[season] = {
      title: season,
      categories: [
        {
          key: 'e2e',
          label: 'Categoria E2E',
          options: [{ key: 'anime-a', label: 'Anime A' }],
        },
      ],
      featuredListSlugs: [],
      rewardCosmeticKeys: ['E2E_TORII'],
    };
    await prisma.gachaCardBack.create({
      data: {
        key: 'E2E_TORII',
        name: 'Moldura Torii E2E',
        type: 'FRAME',
        status: 'PUBLISHED',
      },
    });
    await prisma.gachaConfig.upsert({
      where: { key: configKey },
      create: {
        key: configKey,
        value: { seasons } as Prisma.InputJsonValue,
        label: 'Eventos sazonais',
        group: 'eventos',
      },
      update: { value: { seasons } as Prisma.InputJsonValue },
    });
    const service = new SeasonalEventsService(prisma);
    await service.vote(userId, 'e2e', 'anime-a');
    await expect(service.vote(userId, 'e2e', 'anime-a')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      prisma.seasonalCosmeticUnlock.findFirst({
        where: { userId, cosmeticKey: 'E2E_TORII' },
      }),
    ).resolves.toBeTruthy();
    await expect(
      prisma.user.findUnique({
        where: { id: userId },
        select: { gachaCosmetics: true },
      }),
    ).resolves.toMatchObject({ gachaCosmetics: ['E2E_TORII'] });
  });

  it('keeps each club discussion in its episode and hides future episodes', async () => {
    const anime = await prisma.anime.create({
      data: {
        slug: `club-${suffix}`,
        title: `Club ${suffix}`,
        synopsis: 'E2E club',
      },
    });
    await prisma.episode.createMany({
      data: [1, 2].map((number) => ({
        animeId: anime.id,
        season: 1,
        number,
        title: `Episódio ${number}`,
      })),
    });
    const list = await prisma.communityList.create({
      data: {
        slug: `club-list-${suffix}`,
        ownerId: userId,
        title: `Lista do clube ${suffix}`,
        isPublic: true,
        items: { create: { animeId: anime.id } },
      },
    });
    const rooms = new RoomService(prisma);
    const service = new AnimeClubsService(prisma, rooms);
    const club = await service.create(
      userId,
      list.slug,
      anime.slug,
      new Date(Date.now() + 86_400_000).toISOString(),
    );

    await expect(service.discussion(club.slug, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await prisma.animeClubSession.update({
      where: { clubId_episodeNumber: { clubId: club.id, episodeNumber: 1 } },
      data: { scheduledAt: new Date(Date.now() - 60_000) },
    });
    await service.postDiscussion(
      userId,
      club.slug,
      1,
      'Comentário do episódio 1',
    );
    await expect(service.discussion(club.slug, 2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.discussion(club.slug, 1)).resolves.toHaveLength(1);

    await prisma.animeClub.delete({ where: { id: club.id } });
    await prisma.room.deleteMany({ where: { creatorId: userId } });
    await prisma.communityList.delete({ where: { id: list.id } });
    await prisma.anime.delete({ where: { id: anime.id } });
  });
});

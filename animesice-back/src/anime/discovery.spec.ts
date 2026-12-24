import { AnimeController } from './anime.controller';
import { AnimeService } from './anime.service';
import { TrendsDto } from './discovery.dto';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';

function setup() {
  const db = {
    anime: {
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
    },
    $queryRaw: jest.fn().mockResolvedValue([
      { id: 'a', views: 2, comments: 0, additions: 0 },
      { id: 'b', views: 1, comments: 1, additions: 1 },
    ]),
    $executeRaw: jest.fn().mockResolvedValue(0),
  };
  const api = new AnimeController(
    new AnimeService(db as unknown as PrismaService),
  );
  return { api, db };
}
it('keeps count and draw filters identical', async () => {
  const { api, db } = setup();
  await api.findRandom(
    {
      genre: 'drama',
      audio: 'DUBLADO',
      type: 'MOVIE',
      excludeIds: 'x,y',
      minRating: 8,
      excludeWatched: 'true',
      excludeInLists: 'true',
    },
    { user: { id: 'u' } } as AuthenticatedRequest,
  );
  const where = db.anime.count.mock.calls[0][0].where;
  expect(where).toMatchObject({
    published: true,
    genres: { some: { slug: 'drama' } },
    audio: 'DUBLADO',
    format: 'MOVIE',
    id: { notIn: ['x', 'y'] },
    rating: { gte: 8 },
    episodes: { none: { watchHistories: { some: { userId: 'u' } } } },
    animeList: { none: { userId: 'u' } },
    communityItems: { none: { list: { OR: expect.any(Array) } } },
  });
  expect(db.anime.findMany.mock.calls[0][0].where).toEqual(where);
});

it('composes mood, tag, episode range, listMode, and excludeIds', async () => {
  const { api, db } = setup();
  await api.findRandom(
    {
      genre: 'action',
      mood: 'dark',
      tag: 'isekai',
      minEpisodes: 12,
      maxEpisodes: 24,
      listMode: 'favorites',
      excludeIds: 'seen-1,seen-2',
    },
    { user: { id: 'u1' } } as AuthenticatedRequest,
  );
  const where = db.anime.count.mock.calls[0][0].where;
  expect(where).toMatchObject({
    published: true,
    genres: { some: { slug: 'action' } },
    episodeCount: { gte: 12, lte: 24 },
    id: { notIn: ['seen-1', 'seen-2'] },
  });
  expect(where.AND).toEqual(
    expect.arrayContaining([
      { themes: { has: 'dark' } },
      { themes: { has: 'isekai' } },
      { favorites: { some: { userId: 'u1' } } },
    ]),
  );
});

it('enforces list visibility rules for random saved and all modes', async () => {
  const { api, db } = setup();
  await api.findRandom({ listMode: 'saved' }, {
    user: { id: 'u1' },
  } as AuthenticatedRequest);
  expect(db.anime.count.mock.calls[0][0].where.AND).toEqual(
    expect.arrayContaining([
      {
        communityItems: {
          some: {
            list: {
              saves: { some: { userId: 'u1' } },
              OR: [
                { isPublic: true },
                { ownerId: 'u1' },
                { collaborators: { some: { userId: 'u1' } } },
              ],
            },
          },
        },
      },
    ]),
  );

  await api.findRandom({ listMode: 'all' }, {
    user: { id: 'u1' },
  } as AuthenticatedRequest);
  expect(db.anime.count.mock.calls[1][0].where.AND).toEqual(
    expect.arrayContaining([
      {
        OR: [
          { favorites: { some: { userId: 'u1' } } },
          { animeList: { some: { userId: 'u1' } } },
          {
            communityItems: {
              some: {
                list: {
                  OR: [
                    { ownerId: 'u1' },
                    { collaborators: { some: { userId: 'u1' } } },
                    { saves: { some: { userId: 'u1' } }, isPublic: true },
                  ],
                },
              },
            },
          },
        ],
      },
    ]),
  );
});
it.each([
  ['24h', 1],
  ['7d', 7],
  ['30d', 30],
] as const)('scores %s from the correct instant', async (window, days) => {
  const { api, db } = setup();
  const result = await api.trends({
    ...new TrendsDto(),
    window,
    genre: 'drama',
    audio: 'LEGENDADO',
  });
  expect(result.data.map((a) => a.score)).toEqual([7, 2]);
  expect(Date.now() - +result.start).toBeGreaterThanOrEqual(days * 86400000);
  expect(Date.now() - +result.start).toBeLessThan(days * 86400000 + 5000);
  expect(db.anime.findMany.mock.calls[0][0].where.audio).toBe('LEGENDADO');
});
it('prunes EpisodeView rows older than 90 days in batches', async () => {
  const { db } = setup();
  db.$executeRaw.mockResolvedValueOnce(5000).mockResolvedValueOnce(120);
  const service = new AnimeService(db as unknown as PrismaService);
  const now = new Date('2026-12-20T04:00:00.000Z');
  const result = await service.pruneEpisodeViews(now);
  expect(result.deleted).toBe(5120);
  expect(result.cutoff.toISOString()).toBe('2026-09-21T04:00:00.000Z');
  expect(db.$executeRaw).toHaveBeenCalledTimes(2);
});

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { AnimeReconcilerClient } from '@/watchtower/anime-reconciler.client';
import { ImportService } from './import.service';
import {
  parseAnilistJson,
  parseMalPublicJson,
  parseMalXml,
} from './import.parsers';

describe('import parsers', () => {
  it('parses MAL XML and skips invalid entries', () => {
    const xml = `
      <myanimelist>
        <anime>
          <series_animedb_id>5114</series_animedb_id>
          <series_title><![CDATA[Fullmetal Alchemist: Brotherhood]]></series_title>
          <series_episodes>64</series_episodes>
          <series_type>TV</series_type>
        </anime>
        <anime>
          <series_animedb_id>not-a-number</series_animedb_id>
          <series_title></series_title>
        </anime>
      </myanimelist>
    `;
    const result = parseMalXml(xml);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({
      source: 'mal',
      malId: 5114,
      title: 'Fullmetal Alchemist: Brotherhood',
      episodeCount: 64,
      format: 'TV',
    });
    expect(result.invalid).toHaveLength(1);
  });

  it('parses AniList JSON MediaListCollection and skips invalid entries', () => {
    const result = parseAnilistJson({
      data: {
        MediaListCollection: {
          lists: [
            {
              entries: [
                {
                  status: 'CURRENT',
                  media: {
                    id: 21,
                    idMal: 21,
                    title: { romaji: 'ONE PIECE', english: 'One Piece' },
                    format: 'TV',
                    episodes: 1000,
                  },
                },
                {
                  media: { id: null, title: {} },
                },
              ],
            },
          ],
        },
      },
    });
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.anilistId).toBe(21);
    expect(result.invalid).toHaveLength(1);
  });

  it('parses MAL load.json with anime_media_type_string and API v2 with list_status.status', () => {
    const loadJson = parseMalPublicJson([
      {
        anime_id: 5114,
        anime_title: 'Fullmetal Alchemist: Brotherhood',
        anime_media_type_string: 'TV',
        anime_num_episodes: 64,
        status: 2,
      },
    ]);
    expect(loadJson.entries).toHaveLength(1);
    expect(loadJson.entries[0]).toMatchObject({
      malId: 5114,
      format: 'TV',
      episodeCount: 64,
      rawStatus: '2',
    });

    const v2Json = parseMalPublicJson({
      data: [
        {
          node: {
            id: 1,
            title: 'Cowboy Bebop',
            media_type: 'tv',
            num_episodes: 26,
          },
          list_status: { status: 'completed' },
        },
      ],
    });
    expect(v2Json.entries).toHaveLength(1);
    expect(v2Json.entries[0]).toMatchObject({
      malId: 1,
      format: 'TV',
      episodeCount: 26,
      rawStatus: 'completed',
    });
  });
});

describe('ImportService', () => {
  const prevEnv = process.env.WT_RECONCILER_ENABLED;

  afterEach(() => {
    if (prevEnv === undefined) delete process.env.WT_RECONCILER_ENABLED;
    else process.env.WT_RECONCILER_ENABLED = prevEnv;
  });

  function makePrisma() {
    return {
      anime: { findMany: jest.fn() },
      favorite: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      communityList: { findUnique: jest.fn() },
      communityListItem: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({ order: 2 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      animeSource: {
        create: jest.fn(),
        upsert: jest.fn(),
        createMany: jest.fn(),
      },
    };
  }

  it('reports imported, alreadyExisting, notFound, and invalid without AnimeSource writes', async () => {
    const prisma = makePrisma();
    prisma.anime.findMany
      .mockResolvedValueOnce([
        {
          id: 'a1',
          slug: 'fma-b',
          title: 'Fullmetal Alchemist: Brotherhood',
          malId: 5114,
          anilistId: 5114,
          year: 2009,
          format: 'TV',
          episodeCount: 64,
          studios: [],
          alternativeTitles: [],
          japaneseTitle: null,
          externalIds: [],
        },
        {
          id: 'a2',
          slug: 'cowboy-bebop',
          title: 'Cowboy Bebop',
          malId: 1,
          anilistId: 1,
          year: 1998,
          format: 'TV',
          episodeCount: 26,
          studios: [],
          alternativeTitles: [],
          japaneseTitle: null,
          externalIds: [],
        },
      ])
      .mockResolvedValueOnce([]);
    prisma.favorite.findMany.mockResolvedValue([{ animeId: 'a2' }]);

    const svc = new ImportService(prisma as unknown as PrismaService);
    const result = await svc.importFromRequest('u1', {
      source: 'mal',
      destination: 'favorites',
      xml: `
        <myanimelist>
          <anime><series_animedb_id>5114</series_animedb_id><series_title>Fullmetal Alchemist: Brotherhood</series_title></anime>
          <anime><series_animedb_id>1</series_animedb_id><series_title>Cowboy Bebop</series_title></anime>
          <anime><series_animedb_id>999999</series_animedb_id><series_title>Unknown Show</series_title></anime>
          <anime><series_title></series_title></anime>
        </myanimelist>
      `,
    });

    expect(result.imported).toBe(1);
    expect(result.alreadyExisting).toBe(1);
    expect(result.notFound).toBe(1);
    expect(result.invalid).toBe(1);
    expect(prisma.animeSource.create).not.toHaveBeenCalled();
    expect(prisma.animeSource.upsert).not.toHaveBeenCalled();
    expect(prisma.animeSource.createMany).not.toHaveBeenCalled();
  });

  it('rejects community-list import when listSlug is missing or unauthorized', async () => {
    const prisma = makePrisma();
    const svc = new ImportService(prisma as unknown as PrismaService);

    await expect(
      svc.importFromRequest('u1', {
        source: 'anilist',
        destination: 'community-list',
        payload: { entries: [] },
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.communityList.findUnique.mockResolvedValue({
      id: 'l1',
      ownerId: 'other-user',
      isCollaborative: false,
      collaborators: [],
    });

    await expect(
      svc.importFromRequest('u1', {
        source: 'anilist',
        destination: 'community-list',
        listSlug: 'their-list',
        payload: { entries: [] },
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('reuses AnimeReconcilerClient in batch mode when enabled', async () => {
    process.env.WT_RECONCILER_ENABLED = 'true';
    const prisma = makePrisma();
    prisma.anime.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: 'a-reconciled',
        slug: 'frieren',
        title: 'Sousou no Frieren',
        malId: null,
        anilistId: null,
        year: 2023,
        format: 'TV',
        episodeCount: 28,
        studios: ['Madhouse'],
        alternativeTitles: ['Frieren'],
        japaneseTitle: null,
        externalIds: [],
      },
    ]);

    const reconciler = {
      reconcileBatch: jest.fn().mockResolvedValue({
        protocolVersion: 1,
        thresholds: { autoMatch: 0.85, review: 0.65, minGap: 0.1 },
        results: [
          {
            animeId: '0',
            decision: 'AUTO_MATCH',
            blockingKeys: [],
            matched: {
              provider: 'ANILIST',
              externalId: 'a-reconciled',
              relation: 'EXACT',
              season: null,
              score: 0.95,
              breakdown: [],
            },
            candidates: [],
          },
        ],
      }),
    } as unknown as AnimeReconcilerClient;

    const svc = new ImportService(
      prisma as unknown as PrismaService,
      reconciler,
    );
    const result = await svc.importFromRequest('u1', {
      source: 'anilist',
      destination: 'favorites',
      payload: {
        entries: [
          {
            media: {
              id: 154587,
              title: { romaji: 'Sousou no Frieren' },
              seasonYear: 2023,
            },
          },
        ],
      },
    });

    expect(reconciler.reconcileBatch).toHaveBeenCalledTimes(1);
    expect(result.imported).toBe(1);
    expect(result.items.imported[0]?.animeId).toBe('a-reconciled');
  });

  it('falls back to normalized title match when reconciler does not AUTO_MATCH', async () => {
    process.env.WT_RECONCILER_ENABLED = 'true';
    const prisma = makePrisma();
    const candidate = {
      id: 'a-title-fallback',
      slug: 'frieren',
      title: 'Sousou no Frieren',
      malId: null,
      anilistId: null,
      year: 2023,
      format: 'TV',
      episodeCount: 28,
      studios: ['Madhouse'],
      alternativeTitles: [],
      japaneseTitle: null,
      externalIds: [],
    };
    prisma.anime.findMany
      .mockResolvedValueOnce([]) // exact external id lookup
      .mockResolvedValueOnce([candidate]) // bounded reconciler candidates
      .mockResolvedValueOnce([candidate]); // normalized title fallback

    const reconciler = {
      reconcileBatch: jest.fn().mockResolvedValue({
        protocolVersion: 1,
        thresholds: { autoMatch: 0.85, review: 0.65, minGap: 0.1 },
        results: [
          {
            animeId: '0',
            decision: 'NEEDS_REVIEW',
            blockingKeys: [],
            matched: null,
            candidates: [],
          },
        ],
      }),
    } as unknown as AnimeReconcilerClient;

    const svc = new ImportService(
      prisma as unknown as PrismaService,
      reconciler,
    );
    const result = await svc.importFromRequest('u1', {
      source: 'anilist',
      destination: 'favorites',
      payload: {
        entries: [
          {
            media: {
              id: 154587,
              title: { romaji: 'Sousou no Frieren' },
              seasonYear: 2023,
            },
          },
        ],
      },
    });

    expect(reconciler.reconcileBatch).toHaveBeenCalledTimes(1);
    expect(result.imported).toBe(1);
    expect(result.items.imported[0]?.animeId).toBe('a-title-fallback');
  });
});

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
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(),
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
    prisma.$transaction.mockImplementation(
      (fn: (tx: typeof prisma) => unknown) => fn(prisma),
    );
    return prisma;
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

  it('handles importFromFile for MAL XML, valid/invalid AniList JSON, and missing listSlug', async () => {
    const prisma = makePrisma();
    prisma.anime.findMany.mockResolvedValue([]);
    const svc = new ImportService(prisma as unknown as PrismaService);

    await expect(
      svc.importFromFile(
        'u1',
        'mal',
        'community-list',
        undefined,
        Buffer.from('<anime/>'),
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.importFromFile(
        'u1',
        'anilist',
        'favorites',
        undefined,
        Buffer.from('{bad-json'),
      ),
    ).rejects.toThrow(BadRequestException);

    const malRes = await svc.importFromFile(
      'u1',
      'mal',
      'favorites',
      undefined,
      Buffer.from(
        '<myanimelist><anime><series_animedb_id>7</series_animedb_id><series_title>Test</series_title></anime></myanimelist>',
      ),
    );
    expect(malRes.notFound).toBe(1);

    const aniRes = await svc.importFromFile(
      'u1',
      'anilist',
      'favorites',
      undefined,
      Buffer.from(JSON.stringify([{ media: { id: 42, title: 'Flat Title' } }])),
    );
    expect(aniRes.notFound).toBe(1);
  });

  it('validates missing source inputs and imports into owned/collaborative community-list', async () => {
    const prisma = makePrisma();
    const svc = new ImportService(prisma as unknown as PrismaService);

    await expect(
      svc.importFromRequest('u1', { source: 'mal', destination: 'favorites' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.importFromRequest('u1', {
        source: 'anilist',
        destination: 'favorites',
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.communityList.findUnique.mockResolvedValue(null);
    await expect(
      svc.importFromRequest('u1', {
        source: 'anilist',
        destination: 'community-list',
        listSlug: 'missing',
        payload: { entries: [] },
      }),
    ).rejects.toThrow();

    prisma.communityList.findUnique.mockResolvedValue({
      id: 'l1',
      ownerId: 'u1',
      isCollaborative: false,
      collaborators: [],
    });
    prisma.anime.findMany.mockResolvedValueOnce([
      {
        id: 'a1',
        slug: 'one-piece',
        title: 'One Piece',
        malId: 21,
        anilistId: 21,
        year: 1999,
        format: 'TV',
        episodeCount: 1000,
        studios: [],
        alternativeTitles: [],
        japaneseTitle: null,
        externalIds: [{ provider: 'ANILIST', externalId: '21' }],
      },
      {
        id: 'a2',
        slug: 'naruto',
        title: 'Naruto',
        malId: 20,
        anilistId: 20,
        year: 2002,
        format: 'TV',
        episodeCount: 220,
        studios: [],
        alternativeTitles: [],
        japaneseTitle: null,
        externalIds: [{ provider: 'MAL', externalId: '20' }],
      },
    ]);
    prisma.communityListItem.findMany.mockResolvedValue([{ animeId: 'a2' }]);

    const res = await svc.importFromRequest('u1', {
      source: 'anilist',
      destination: 'community-list',
      listSlug: 'my-list',
      payload: {
        entries: [
          { media: { id: 21, title: { romaji: 'One Piece' } } },
          { media: { id: 20, title: { romaji: 'Naruto' } } },
        ],
      },
    });
    expect(res.imported).toBe(1);
    expect(res.alreadyExisting).toBe(1);
    expect(prisma.communityListItem.createMany).toHaveBeenCalledTimes(1);
  });

  it('covers parser edge cases for malformed MAL XML, AniList JSON, and MAL public JSON', () => {
    expect(parseMalXml('<empty/>').invalid).toHaveLength(1);
    expect(parseAnilistJson('not-an-object').invalid).toHaveLength(1);
    expect(parseAnilistJson(['bad-item']).invalid).toHaveLength(1);
    expect(parseMalPublicJson({ notList: true }).invalid).toHaveLength(1);
    expect(
      parseMalPublicJson(['bad-item', { anime_id: 0, anime_title: '' }])
        .invalid,
    ).toHaveLength(2);
  });

  it('handles public username fetches for AniList and MAL (load.json + API v2)', async () => {
    const prisma = makePrisma();
    prisma.anime.findMany.mockResolvedValue([]);
    const svc = new ImportService(prisma as unknown as PrismaService);
    const origFetch = global.fetch;
    const origClientId = process.env.MAL_CLIENT_ID;

    try {
      // AniList ok
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            MediaListCollection: {
              lists: [
                { entries: [{ media: { id: 1, title: { romaji: 'A' } } }] },
              ],
            },
          },
        }),
      });
      const aniOk = await svc.importFromRequest('u1', {
        source: 'anilist',
        destination: 'favorites',
        username: 'tester',
      });
      expect(aniOk.notFound).toBe(1);

      // AniList fail
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: false,
        status: 500,
      });
      await expect(
        svc.importFromRequest('u1', {
          source: 'anilist',
          destination: 'favorites',
          username: 'tester',
        }),
      ).rejects.toThrow(BadRequestException);

      // MAL load.json
      delete process.env.MAL_CLIENT_ID;
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            anime_id: 5,
            anime_title: 'Test Show',
            anime_media_type_string: 'TV',
            status: 1,
          },
        ],
      });
      const malLoad = await svc.importFromRequest('u1', {
        source: 'mal',
        destination: 'favorites',
        username: 'tester',
      });
      expect(malLoad.notFound).toBe(1);

      // MAL v2 with paging
      process.env.MAL_CLIENT_ID = 'client-123';
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: [
              {
                node: { id: 1, title: 'One' },
                list_status: { status: 'watching' },
              },
            ],
            paging: { next: 'https://api.myanimelist.net/v2/next' },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: [
              {
                node: { id: 2, title: 'Two' },
                list_status: { status: 'completed' },
              },
            ],
          }),
        });
      const malV2 = await svc.importFromRequest('u1', {
        source: 'mal',
        destination: 'favorites',
        username: 'tester',
      });
      expect(malV2.notFound).toBe(2);
    } finally {
      global.fetch = origFetch;
      if (origClientId === undefined) delete process.env.MAL_CLIENT_ID;
      else process.env.MAL_CLIENT_ID = origClientId;
    }
  });

  it('matches normalized punctuation/alias variants in fallback and rejects malformed MAL IDs', async () => {
    const prisma = makePrisma();
    prisma.anime.findMany
      .mockResolvedValueOnce([]) // exact external id lookup
      .mockResolvedValueOnce([
        {
          id: 'a-sg',
          slug: 'steins-gate',
          title: 'Steins;Gate',
          malId: null,
          anilistId: null,
          year: 2011,
          format: 'TV',
          episodeCount: 24,
          studios: [],
          alternativeTitles: [],
          japaneseTitle: null,
          externalIds: [],
        },
      ]);
    const svc = new ImportService(prisma as unknown as PrismaService);
    const res = await svc.importFromRequest('u1', {
      source: 'mal',
      destination: 'favorites',
      xml: `
        <myanimelist>
          <anime><series_animedb_id>9253</series_animedb_id><series_title>Steins Gate</series_title></anime>
          <anime><series_animedb_id>9253</series_animedb_id><series_title>Steins Gate</series_title></anime>
          <anime><series_animedb_id>abc</series_animedb_id><series_title>Bad ID</series_title></anime>
        </myanimelist>
      `,
    });
    expect(res.imported).toBe(1);
    expect(res.alreadyExisting).toBe(1);
    expect(res.invalid).toBe(1);
    expect(res.total).toBe(3);
    // Deterministic unbounded title lookup (no arbitrary take: 2000)
    expect(prisma.anime.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { published: true },
        orderBy: { id: 'asc' },
      }),
    );
  });

  it('does not follow untrusted MAL paging.next host', async () => {
    const prisma = makePrisma();
    prisma.anime.findMany.mockResolvedValue([]);
    const svc = new ImportService(prisma as unknown as PrismaService);
    const origFetch = global.fetch;
    const origClientId = process.env.MAL_CLIENT_ID;
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [
          {
            node: { id: 1, title: 'One' },
            list_status: { status: 'watching' },
          },
        ],
        paging: { next: 'https://evil.example/steal-header' },
      }),
    });
    try {
      process.env.MAL_CLIENT_ID = 'secret-id';
      global.fetch = mockFetch;
      const res = await svc.importFromRequest('u1', {
        source: 'mal',
        destination: 'favorites',
        username: 'tester',
      });
      expect(res.notFound).toBe(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    } finally {
      global.fetch = origFetch;
      if (origClientId === undefined) delete process.env.MAL_CLIENT_ID;
      else process.env.MAL_CLIENT_ID = origClientId;
    }
  });

  it('fetchBoundedJson lê corpo em stream e rejeita payload acima do limite ou erro HTTP cancelando o stream', async () => {
    const prisma = makePrisma();
    const svc = new ImportService(prisma as unknown as PrismaService);
    const origFetch = global.fetch;

    const makeStream = (chunks: string[]) => {
      let i = 0;
      const cancel = jest.fn().mockResolvedValue(undefined);
      const body = {
        cancel,
        getReader: () => ({
          read: jest.fn(() => {
            const chunk = chunks[i++];
            return Promise.resolve(
              chunk !== undefined
                ? { done: false, value: new TextEncoder().encode(chunk) }
                : { done: true, value: undefined },
            );
          }),
          cancel,
          releaseLock: jest.fn(),
        }),
      };
      return { body, cancel };
    };

    try {
      const okStream = makeStream(['{"ok":', 'true}']);
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-length': '11' }),
        body: okStream.body,
      });
      await expect(
        (svc as any).fetchBoundedJson(
          'https://example.test/ok',
          undefined,
          'MAL',
          64,
        ),
      ).resolves.toEqual({ ok: true });

      const errStream = makeStream(['err']);
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers(),
        body: errStream.body,
      });
      await expect(
        (svc as any).fetchBoundedJson(
          'https://example.test/err',
          undefined,
          'MAL',
          64,
        ),
      ).rejects.toThrow('Falha ao consultar lista pública MAL (503).');
      expect(errStream.cancel).toHaveBeenCalled();

      const hugeHeaderStream = makeStream(['x']);
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-length': '1024' }),
        body: hugeHeaderStream.body,
      });
      await expect(
        (svc as any).fetchBoundedJson(
          'https://example.test/big-hdr',
          undefined,
          'MAL',
          64,
        ),
      ).rejects.toThrow('excedeu o limite permitido');
      expect(hugeHeaderStream.cancel).toHaveBeenCalled();

      const hugeBodyStream = makeStream(['a'.repeat(40), 'b'.repeat(40)]);
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        headers: new Headers(),
        body: hugeBodyStream.body,
      });
      await expect(
        (svc as any).fetchBoundedJson(
          'https://example.test/big-body',
          undefined,
          'MAL',
          64,
        ),
      ).rejects.toThrow('excedeu o limite permitido');
      expect(hugeBodyStream.cancel).toHaveBeenCalled();
    } finally {
      global.fetch = origFetch;
    }
  });
});

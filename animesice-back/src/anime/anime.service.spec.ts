import { NotFoundException } from '@nestjs/common';
import { AnimeAliasLocale, AudioType } from '@prisma/client';
import { CatalogSearchEngine } from '@animesice/catalog-search-napi';
import { AnimeService } from '@/anime/anime.service';
import { DEFAULT_PAGE_SIZE } from '@/common/constants';

function makePrisma() {
  // Mocks tipados como jest.Mock (não como fn de aridade 0): o tsconfig é
  // strict + noUncheckedIndexedAccess, então acessos a mock.calls[0][0]
  // precisam de um calls tipado como any[][].
  const anime = {
    findMany: jest.fn(async () => []) as jest.Mock,
    count: jest.fn(async () => 0) as jest.Mock,
    findUnique: jest.fn(async () => null) as jest.Mock,
    findFirst: jest.fn(async () => null) as jest.Mock,
  };
  const episode = {
    findMany: jest.fn(async () => []) as jest.Mock,
  };
  const favorite = { count: jest.fn(async () => 0) as jest.Mock };
  const rating = {
    aggregate: jest.fn(async () => ({
      _avg: { score: 5 },
      _min: { score: 1 },
      _max: { score: 10 },
    })) as jest.Mock,
    count: jest.fn(async () => 1) as jest.Mock,
  };
  const prisma = {
    anime,
    episode,
    favorite,
    rating,
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    $queryRaw: jest.fn(async () => []) as jest.Mock,
  };
  return prisma;
}

describe('AnimeService (busca/filtros/paginação)', () => {
  function build() {
    const prisma = makePrisma();
    const svc = new AnimeService(prisma as any);
    return { svc, prisma };
  }

  it('busca monta OR em title/japaneseTitle/slug/aliases com insensitive', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ search: 'kaguya' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.OR).toEqual([
      { title: { contains: 'kaguya', mode: 'insensitive' } },
      { japaneseTitle: { contains: 'kaguya', mode: 'insensitive' } },
      { slug: { contains: 'kaguya', mode: 'insensitive' } },
      {
        aliases: {
          some: { title: { contains: 'kaguya', mode: 'insensitive' } },
        },
      },
    ]);
  });

  it('genres vira some slug in', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ genres: 'acao, comedia' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.genres).toEqual({
      some: { slug: { in: ['acao', 'comedia'] } },
    });
  });

  it('mapeia filtros escalares (status/audio/format/year/season/ageRating)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({
      status: 'ONGOING',
      audio: 'DUBLADO',
      format: 'TV',
      year: '2024',
      season: 'WINTER',
      ageRating: 'PG-13',
    });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.status).toBe('ONGOING');
    expect(arg.where.audio).toBe('DUBLADO');
    expect(arg.where.format).toBe('TV');
    expect(arg.where.year).toBe(2024);
    expect(arg.where.season).toBe('WINTER');
    expect(arg.where.ageRating).toBe('PG-13');
  });

  it('minScore/maxScore viram rating gte/lte', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ minScore: '7.5', maxScore: '9.0' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.rating).toEqual({ gte: 7.5, lte: 9.0 });
  });

  it('published sempre true (endpoint público ignora filtro do cliente)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({});
    expect(prisma.anime.findMany.mock.calls[0][0].where.published).toBe(true);
    await svc.findAll({ published: 'false' });
    expect(prisma.anime.findMany.mock.calls[1][0].where.published).toBe(true);
  });

  it.each([
    ['rating', { rating: 'desc' }],
    ['recentlyAdded', { createdAt: 'desc' }],
    ['views', { episodes: { _count: 'desc' } }],
    ['year', { year: 'desc' }],
    ['title', { title: 'asc' }],
  ])('mapeia sort "%s"', async (sort, expected) => {
    const { svc, prisma } = build();
    await svc.findAll({ sort: sort });
    expect(prisma.anime.findMany.mock.calls[0][0].orderBy).toEqual(expected);
  });

  it('sem sort usa rating desc (padrão)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({});
    expect(prisma.anime.findMany.mock.calls[0][0].orderBy).toEqual({
      rating: 'desc',
    });
  });

  it('pagina com skip/take e aplica caps (0 e >MAX)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ page: '2', limit: '5' });
    expect(prisma.anime.findMany.mock.calls[0][0].skip).toBe(5);
    expect(prisma.anime.findMany.mock.calls[0][0].take).toBe(5);

    await svc.findAll({ page: '0', limit: '9999' });
    expect(prisma.anime.findMany.mock.calls[1][0].skip).toBe(0);
    expect(prisma.anime.findMany.mock.calls[1][0].take).toBe(100);
  });

  it('retorna meta de paginação com totalPages', async () => {
    const { svc, prisma } = build();
    prisma.anime.count.mockResolvedValue(23);
    const res = await svc.findAll({});
    expect(res.meta).toEqual({
      total: 23,
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
      totalPages: 3,
    });
  });

  it('findBySlug inclui genres/episodes (asc)/schedules e filtra published', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValueOnce([
      {
        id: 'a1',
        slug: 'x',
        title: 'Anime X',
        audio: AudioType.LEGENDADO,
        genres: [],
        episodes: [],
        animeSchedules: [],
        aliases: [
          {
            id: 'al1',
            locale: AnimeAliasLocale.ptBR,
            title: 'Título PT',
            source: 'MANUAL',
            isPrimary: true,
            kind: 'MAIN',
          },
        ],
      },
    ]);
    const result = await svc.findBySlug('x');
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ slug: { in: ['x'] }, published: true });
    expect(arg.include.episodes.orderBy).toEqual({ number: 'asc' });
    expect(arg.include.aliases).toBeDefined();
    expect(result.aliases).toEqual([
      expect.objectContaining({ locale: 'pt-BR', kind: 'MAIN' }),
    ]);
  });

  it('findBySlug lança 404 quando o anime não existe', async () => {
    const { svc } = build();
    await expect(svc.findBySlug('nao-existe')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('findBySlug lança 404 quando o anime não está publicado', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([]);
    await expect(svc.findBySlug('rascunho')).rejects.toThrow(NotFoundException);
  });

  it('findEpisodesBySlug ordena desc, filtra published e lança 404', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([{ id: 'a1', episodes: [] }]);
    await svc.findEpisodesBySlug('x');
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ slug: { in: ['x'] }, published: true });
    expect(arg.include.episodes.orderBy).toEqual({ number: 'desc' });

    prisma.anime.findMany.mockResolvedValue([]);
    await expect(svc.findEpisodesBySlug('x')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('findRelated devolve [] quando o anime não tem gêneros', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      {
        id: 'a1',
        slug: 'x',
        title: 'X',
        anilistId: null,
        genres: [],
        episodes: [],
      },
    ]);
    expect(await svc.findRelated('x')).toEqual([]);
  });

  it('findRelated busca por gêneros excluindo o próprio, com take cap', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany
      .mockResolvedValueOnce([
        {
          id: 'a1',
          slug: 'x',
          title: 'X',
          anilistId: null,
          genres: [{ id: 'g1' }, { id: 'g2' }],
          episodes: [],
        },
      ])
      .mockResolvedValueOnce([]);
    await svc.findRelated('x', 999);
    const arg = prisma.anime.findMany.mock.calls[1][0];
    expect(arg.where.id.not).toBe('a1');
    expect(arg.where.published).toBe(true);
    expect(arg.where.genres).toEqual({
      some: { id: { in: ['g1', 'g2'] } },
    });
    expect(arg.take).toBe(12);
    expect(arg.orderBy).toEqual({ rating: 'desc' });
  });

  it('findStats agrega favoritos e ratings', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      { id: 'a1', slug: 'x', title: 'X', anilistId: null, episodes: [] },
    ]);
    const stats = await svc.findStats('x');
    expect(stats).toEqual({
      favorites: 0,
      ratingAverage: 5,
      ratingCount: 1,
      ratingMin: 1,
      ratingMax: 10,
    });
  });

  it('findRandom devolve null sem animes publicados', async () => {
    const { svc, prisma } = build();
    prisma.anime.count.mockResolvedValue(0);
    expect(await svc.findRandom()).toBeNull();
  });

  it('findRandom busca um publicado aleatório', async () => {
    const { svc, prisma } = build();
    prisma.anime.count.mockResolvedValue(5);
    prisma.anime.findMany.mockResolvedValue([{ id: 'a1', genres: [] }]);
    const res = await svc.findRandom();
    expect(res).not.toBeNull();
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.published).toBe(true);
    expect(arg.take).toBe(1);
  });

  it('findTop ordena por rating desc com cap 100', async () => {
    const { svc, prisma } = build();
    await svc.findTop(500);
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.orderBy).toEqual({ rating: 'desc' });
    expect(arg.take).toBe(100);
  });

  it('findTrending soma views da janela e preserva a ordem do ranking', async () => {
    const { svc, prisma } = build();
    prisma.episode.findMany.mockResolvedValue([
      { animeId: 'b', views: 3 },
      { animeId: 'a', views: 10 },
      { animeId: 'a', views: 5 },
    ]);
    prisma.anime.findMany.mockResolvedValue([
      { id: 'a', genres: [] },
      { id: 'b', genres: [] },
    ]);
    const res = await svc.findTrending(10, 7);
    expect(res.map((a: { id: string }) => a.id)).toEqual(['a', 'b']);
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.id.in).toEqual(['a', 'b']);
    expect(arg.where.published).toBe(true);
  });

  it('findTrending cai no findTop quando não há views na janela', async () => {
    const { svc, prisma } = build();
    prisma.episode.findMany.mockResolvedValue([]);
    await svc.findTrending(10, 7);
    expect(prisma.anime.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { rating: 'desc' } }),
    );
  });

  it('busca fuzzy: ranking por similaridade substitui o OR e reordena por relevância', async () => {
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'a2' }, { id: 'a1' }]);
    prisma.anime.findMany.mockResolvedValue([
      { id: 'a1', genres: [] },
      { id: 'a2', genres: [] },
    ]);
    const res = await svc.findAll({ search: 'kaguy' });
    expect(res.data.map((a: { id: string }) => a.id)).toEqual(['a2', 'a1']);
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.id).toEqual({ in: ['a2', 'a1'] });
    expect(arg.where.OR).toBeUndefined();
  });

  it('busca fuzzy: pagina sobre o ranking de relevância, não por rating (match exato não some)', async () => {
    const { svc, prisma } = build();
    // Ranking fuzzy: match exato ('a3') em 1º; por rating a ordem seria
    // 'a1','a2','a3' — a busca antiga pegava só os 2 primeiros por rating e
    // o match exato escapava da página 1.
    prisma.$queryRaw.mockResolvedValue([
      { id: 'a3' },
      { id: 'a1' },
      { id: 'a2' },
    ]);
    prisma.anime.findMany.mockImplementation(async (args: any) => {
      if (args.select) return [{ id: 'a3' }, { id: 'a1' }, { id: 'a2' }];
      const ids: string[] = args.where.id.in;
      return ids.map((id: string) => ({ id, genres: [] }));
    });
    const res = await svc.findAll({
      search: 'spy x family',
      page: '1',
      limit: '2',
    });
    expect(res.data.map((a: { id: string }) => a.id)).toEqual(['a3', 'a1']);
    expect(res.meta.total).toBe(3);
    // A página 2 continua o ranking (não reinicia por rating).
    const res2 = await svc.findAll({
      search: 'spy x family',
      page: '2',
      limit: '2',
    });
    expect(res2.data.map((a: { id: string }) => a.id)).toEqual(['a2']);
    expect(res2.meta.total).toBe(3);
  });

  it('busca fuzzy com sort explícito honra o sort (sem reordenar)', async () => {
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'a2' }, { id: 'a1' }]);
    prisma.anime.findMany.mockResolvedValue([
      { id: 'a1', genres: [] },
      { id: 'a2', genres: [] },
    ]);
    const res = await svc.findAll({ search: 'kaguy', sort: 'rating' });
    expect(res.data.map((a: { id: string }) => a.id)).toEqual(['a1', 'a2']);
    expect(prisma.anime.findMany.mock.calls[0][0].orderBy).toEqual({
      rating: 'desc',
    });
  });

  it('fuzzy sem candidatos acima do limiar cai no contains (OR presente)', async () => {
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([]);
    await svc.findAll({ search: 'kaguya' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.id).toBeUndefined();
    expect(arg.where.OR).toBeDefined();
  });

  it('fuzzy indisponível (extensão ausente) degrada p/ contains sem quebrar', async () => {
    const { svc, prisma } = build();
    prisma.$queryRaw.mockRejectedValue(
      new Error('function similarity(text,text) does not exist'),
    );
    const res = await svc.findAll({ search: 'kaguya' });
    expect(res.data).toEqual([]);
    expect(prisma.anime.findMany.mock.calls[0][0].where.OR).toBeDefined();
  });

  it('queries curtas (<3 chars) pulam a fuzzy e usam contains', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ search: 'ka' });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('fuzzy compõe com outros filtros (id in + gêneros coexistindo)', async () => {
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    prisma.anime.findMany.mockResolvedValue([
      { id: 'a1', genres: [] },
      { id: 'a2', genres: [] },
    ]);
    await svc.findAll({ search: 'kaguya', genres: 'comedia' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.id).toEqual({ in: ['a1', 'a2'] });
    expect(arg.where.genres).toEqual({ some: { slug: { in: ['comedia'] } } });
    expect(arg.where.OR).toBeUndefined();
  });

  it('vitrine default exclui catálogo adulto (A18 + gênero hentai)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({});
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.AND).toEqual(
      expect.arrayContaining([
        { OR: [{ ageRating: null }, { ageRating: { not: 'A18' } }] },
        { NOT: { genres: { some: { slug: 'hentai' } } } },
      ]),
    );
  });

  it('includeHentai sem flag continua excluindo (fail-closed)', async () => {
    const { svc, prisma } = build();
    await svc.findAll({ includeHentai: '1' });
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.AND).toBeDefined();
  });

  it('includeHentai com ADULT_CATALOG_ENABLED=true libera a busca', async () => {
    process.env.ADULT_CATALOG_ENABLED = 'true';
    try {
      const { svc, prisma } = build();
      await svc.findAll({ includeHentai: '1' });
      const arg = prisma.anime.findMany.mock.calls[0][0];
      expect(arg.where.AND).toBeUndefined();
    } finally {
      delete process.env.ADULT_CATALOG_ENABLED;
    }
  });

  it('SITE_MODE=hentai nunca exclui (blindagem do fork)', async () => {
    process.env.SITE_MODE = 'hentai';
    try {
      const { svc, prisma } = build();
      await svc.findAll({});
      const arg = prisma.anime.findMany.mock.calls[0][0];
      expect(arg.where.AND).toBeUndefined();
      await svc.findTop(5);
      expect(prisma.anime.findMany.mock.calls[1][0].where.AND).toBeUndefined();
    } finally {
      delete process.env.SITE_MODE;
    }
  });

  it('vitrines (top/random) excluem adulto por padrão', async () => {
    const { svc, prisma } = build();
    await svc.findTop(5);
    expect(prisma.anime.findMany.mock.calls[0][0].where.AND).toBeDefined();
    prisma.anime.count.mockResolvedValue(5);
    prisma.anime.findMany.mockResolvedValue([{ id: 'a1', genres: [] }]);
    await svc.findRandom();
    const arg = prisma.anime.findMany.mock.calls[1][0];
    expect(arg.where.AND).toBeDefined();
  });

  it('findCalendar agrupa por dia da semana e separa não-agendados', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      {
        id: 'a1',
        animeSchedules: [{ dayOfWeek: 1, time: '18:00' }],
        genres: [],
      },
      { id: 'a2', animeSchedules: [], genres: [] },
    ]);
    const res = await svc.findCalendar('WINTER', '2024');
    expect(res.byDay[1]!.animes.map((a: { id: string }) => a.id)).toEqual([
      'a1',
    ]);
    expect(res.unscheduled.map((a: { id: string }) => a.id)).toEqual(['a2']);
    const arg = prisma.anime.findMany.mock.calls[0][0];
    expect(arg.where.season).toBe('WINTER');
    expect(arg.where.year).toBe(2024);
  });
});

describe('AnimeService catalog search rollout', () => {
  const originalMode = process.env.CATALOG_SEARCH_MODE;
  let searchSpy: jest.SpyInstance;
  let statsSpy: jest.SpyInstance;
  let rebuildSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.CATALOG_SEARCH_MODE = 'off';
    rebuildSpy = jest.spyOn(CatalogSearchEngine.prototype, 'rebuild');
    searchSpy = jest.spyOn(CatalogSearchEngine.prototype, 'search');
    statsSpy = jest.spyOn(CatalogSearchEngine.prototype, 'stats');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalMode === undefined) delete process.env.CATALOG_SEARCH_MODE;
    else process.env.CATALOG_SEARCH_MODE = originalMode;
  });

  function build() {
    const prisma = makePrisma();
    const svc = new AnimeService(prisma as any);
    return { svc, prisma };
  }

  it('off usa somente a busca fuzzy do Postgres', async () => {
    process.env.CATALOG_SEARCH_MODE = 'off';
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'pg-id' }]);

    await svc.findAll({ search: 'kaguya' });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.anime.findMany).toHaveBeenCalledTimes(1);
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it.each([
    [
      'native error',
      () =>
        searchSpy.mockImplementation(() => {
          throw new Error('native failure');
        }),
    ],
    [
      'index not ready',
      () => statsSpy.mockReturnValue({ docCount: 0, isReady: false }),
    ],
  ])(
    'shadow sempre usa o resultado do Postgres quando há %s',
    async (_reason, configure) => {
      process.env.CATALOG_SEARCH_MODE = 'shadow';
      const { svc, prisma } = build();
      prisma.$queryRaw.mockResolvedValue([{ id: 'pg-id' }]);
      prisma.anime.findMany.mockImplementation(async (args: any) =>
        args.select?.id ? [{ id: 'pg-id' }] : [{ id: 'pg-id', genres: [] }],
      );
      configure();

      const result = await svc.findAll({ search: 'kaguya' });

      expect(result.data.map((anime: { id: string }) => anime.id)).toEqual([
        'pg-id',
      ]);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    },
  );

  it('primary mantém a ordem nativa quando o índice está pronto', async () => {
    process.env.CATALOG_SEARCH_MODE = 'primary';
    statsSpy.mockReturnValue({ docCount: 2, isReady: true });
    searchSpy.mockReturnValue(
      JSON.stringify([
        { document: { id: 'native-b' } },
        { document: { id: 'native-a' } },
      ]),
    );
    const { svc, prisma } = build();
    prisma.anime.findMany.mockImplementation(async (args: any) => {
      if (args.where.id?.in)
        return (args.where.id.in as string[]).map((id) => ({ id, genres: [] }));
      return [];
    });

    const result = await svc.findAll({ search: 'kaguya' });

    expect(result.data.map((anime: { id: string }) => anime.id)).toEqual([
      'native-b',
      'native-a',
    ]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it.each([
    [
      'native error',
      () =>
        searchSpy.mockImplementation(() => {
          throw new Error('native failure');
        }),
    ],
    [
      'index not ready',
      () => statsSpy.mockReturnValue({ docCount: 0, isReady: false }),
    ],
  ])('primary volta ao Postgres quando há %s', async (_reason, configure) => {
    process.env.CATALOG_SEARCH_MODE = 'primary';
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'pg-id' }]);
    prisma.anime.findMany.mockImplementation(async (args: any) =>
      args.select?.id ? [{ id: 'pg-id' }] : [{ id: 'pg-id', genres: [] }],
    );
    configure();

    const result = await svc.findAll({ search: 'kaguya' });

    expect(result.data.map((anime: { id: string }) => anime.id)).toEqual([
      'pg-id',
    ]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('shadow emite log estruturado de latência e divergência mantendo Postgres', async () => {
    process.env.CATALOG_SEARCH_MODE = 'shadow';
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    statsSpy.mockReturnValue({ docCount: 2, isReady: true });
    searchSpy.mockReturnValue(
      JSON.stringify([
        { document: { id: 'native-a' } },
        { document: { id: 'pg-b' } },
      ]),
    );
    const { svc, prisma } = build();
    prisma.$queryRaw.mockResolvedValue([{ id: 'pg-a' }, { id: 'pg-b' }]);
    prisma.anime.findMany.mockImplementation(async (args: any) => {
      if (args.select?.aliases && args.select?.genres) return [];
      return args.select?.id
        ? [{ id: 'pg-a' }, { id: 'pg-b' }]
        : [
            { id: 'pg-a', genres: [] },
            { id: 'pg-b', genres: [] },
          ];
    });

    const result = await svc.findAll({ search: 'kaguya' });

    expect(result.data.map((anime: { id: string }) => anime.id)).toEqual([
      'pg-a',
      'pg-b',
    ]);
    const shadowLog = infoSpy.mock.calls
      .map((call) => JSON.parse(String(call[0])) as Record<string, unknown>)
      .find((entry) => entry.event === 'catalog_search.shadow');
    expect(shadowLog).toMatchObject({
      event: 'catalog_search.shadow',
      mode: 'shadow',
      queryLength: 6,
      nativeDocCount: 2,
      pgCount: 2,
      nativeCount: 2,
      overlapCount: 1,
      top1Matches: false,
      exactOrderMatch: false,
      diverged: true,
    });
    expect(typeof shadowLog?.pgLatencyMs).toBe('number');
    expect(typeof shadowLog?.nativeLatencyMs).toBe('number');
  });

  it('primary emite log estruturado de latência e fallback quando falha', async () => {
    process.env.CATALOG_SEARCH_MODE = 'primary';
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    statsSpy.mockReturnValue({ docCount: 1, isReady: true });
    searchSpy.mockReturnValue(
      JSON.stringify([{ document: { id: 'native-b' } }]),
    );
    const { svc, prisma } = build();
    prisma.anime.findMany.mockImplementation(async (args: any) =>
      args.where.id?.in ? [{ id: 'native-b', genres: [] }] : [],
    );

    await svc.findAll({ search: 'kaguya' });

    const primaryLog = infoSpy.mock.calls
      .map((call) => JSON.parse(String(call[0])) as Record<string, unknown>)
      .find((entry) => entry.event === 'catalog_search.primary');
    expect(primaryLog).toMatchObject({
      event: 'catalog_search.primary',
      mode: 'primary',
      nativeDocCount: 1,
      nativeCount: 1,
    });
    expect(typeof primaryLog?.nativeLatencyMs).toBe('number');

    statsSpy.mockReturnValue({ docCount: 0, isReady: false });
    prisma.$queryRaw.mockResolvedValue([{ id: 'pg-id' }]);
    prisma.anime.findMany.mockImplementation(async (args: any) =>
      args.select?.id ? [{ id: 'pg-id' }] : [{ id: 'pg-id', genres: [] }],
    );

    const fallback = await svc.findAll({ search: 'kaguya' });
    expect(fallback.data.map((anime: { id: string }) => anime.id)).toEqual([
      'pg-id',
    ]);
    const fallbackLog = errorSpy.mock.calls
      .map((call) => JSON.parse(String(call[0])) as Record<string, unknown>)
      .find((entry) => entry.event === 'catalog_search.fallback');
    expect(fallbackLog).toMatchObject({
      event: 'catalog_search.fallback',
      mode: 'primary',
      fallback: 'postgres',
      reason: 'catalog search index is not ready',
    });
    expect(typeof fallbackLog?.pgLatencyMs).toBe('number');
  });

  it('refresh é no-op quando CATALOG_SEARCH_MODE não está definido e valor inválido cai para off', async () => {
    delete process.env.CATALOG_SEARCH_MODE;
    const { svc, prisma } = build();

    await svc.refreshCatalogSearchIndex();
    expect(rebuildSpy).not.toHaveBeenCalled();

    process.env.CATALOG_SEARCH_MODE = 'invalid-mode';
    prisma.$queryRaw.mockResolvedValue([{ id: 'pg-id' }]);
    await svc.findAll({ search: 'kaguya' });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('refresh preserva índice saudável quando rebuild falha e getSearchEngine não fixa promise rejeitada', async () => {
    process.env.CATALOG_SEARCH_MODE = 'primary';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { svc, prisma } = build();

    prisma.anime.findMany.mockRejectedValueOnce(new Error('db down'));
    await expect(svc.findAll({ search: 'kaguya' })).resolves.toBeDefined();

    // Próxima chamada consegue tentar rebuild novamente.
    prisma.anime.findMany.mockResolvedValueOnce([]);
    await svc.refreshCatalogSearchIndex();
    expect(rebuildSpy).toHaveBeenCalledTimes(1);

    // Falha num refresh subsequente não descarta o índice anterior.
    prisma.anime.findMany.mockRejectedValueOnce(new Error('transient error'));
    await svc.refreshCatalogSearchIndex();
    searchSpy.mockReturnValue('[]');
    prisma.$queryRaw.mockClear();
    await svc.findAll({ search: 'kaguya' });
    expect(searchSpy).toHaveBeenCalledTimes(1);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('monta snapshot só com Anime, aliases e gêneros, sem AnimeSource', async () => {
    process.env.CATALOG_SEARCH_MODE = 'primary';
    statsSpy.mockReturnValue({ docCount: 1, isReady: true });
    searchSpy.mockReturnValue('[]');
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValueOnce([
      {
        id: 'a1',
        title: 'Título',
        japaneseTitle: 'タイトル',
        alternativeTitles: ['English title'],
        year: 2024,
        rating: 8,
        aliases: [
          {
            title: 'English Alias',
            locale: AnimeAliasLocale.en,
            kind: 'ALIAS',
          },
          { title: 'PT Alias', locale: AnimeAliasLocale.ptBR, kind: 'MAIN' },
          { title: 'Alias', locale: AnimeAliasLocale.jaLatn, kind: 'ALIAS' },
          { title: '日本語', locale: AnimeAliasLocale.ja, kind: 'ALIAS' },
        ],
        genres: [{ slug: 'action' }],
      },
    ]);

    await svc.findAll({ search: 'title' });

    const snapshot = prisma.anime.findMany.mock.calls[0][0];
    expect(snapshot.where).toEqual({ published: true });
    expect(snapshot.select).toMatchObject({
      title: true,
      japaneseTitle: true,
      alternativeTitles: true,
      aliases: { select: { title: true, locale: true, kind: true } },
      genres: { select: { slug: true } },
    });
    expect(snapshot.select).not.toHaveProperty('sourceMappings');
    expect(snapshot.select).not.toHaveProperty('AnimeSource');
    expect(JSON.parse(rebuildSpy.mock.calls[0][0])).toEqual([
      expect.objectContaining({
        id: 'a1',
        aliases: expect.arrayContaining([
          { value: 'Título', locale: 'pt-BR', kind: 'MAIN' },
          { value: 'English Alias', locale: 'en', kind: 'ALIAS' },
          { value: 'PT Alias', locale: 'pt-BR', kind: 'MAIN' },
          { value: 'Alias', locale: 'ja-Latn', kind: 'ALIAS' },
          { value: '日本語', locale: 'ja', kind: 'ALIAS' },
        ]),
        tags: ['action'],
        year: 2024,
      }),
    ]);
  });
});

describe('AnimeService (MyAnimeList calendar)', () => {
  const originalClientId = process.env.MAL_CLIENT_ID;
  const originalSiteMode = process.env.SITE_MODE;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.MAL_CLIENT_ID = originalClientId;
    if (originalSiteMode === undefined) {
      delete process.env.SITE_MODE;
    } else {
      process.env.SITE_MODE = originalSiteMode;
    }
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function build() {
    const prisma = makePrisma();
    const svc = new AnimeService(prisma as any);
    return { svc, prisma };
  }

  it('throws ServiceUnavailable when MAL_CLIENT_ID missing', async () => {
    delete process.env.MAL_CLIENT_ID;
    const { svc } = build();
    await expect(svc.findMyAnimeListCalendar()).rejects.toThrow();
  });

  it('throws BadRequest for invalid season', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    const { svc } = build();
    await expect(svc.findMyAnimeListCalendar('INVALID')).rejects.toThrow();
  });

  it('throws BadRequest for invalid year format/range', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    const { svc } = build();
    await expect(
      svc.findMyAnimeListCalendar('WINTER', 'abc'),
    ).rejects.toThrow();
    await expect(
      svc.findMyAnimeListCalendar('WINTER', '1800'),
    ).rejects.toThrow();
    await expect(
      svc.findMyAnimeListCalendar('WINTER', '2099'),
    ).rejects.toThrow();
  });

  it('throws ServiceUnavailable on fetch throw', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => {
      throw new Error('net');
    }) as any;
    const { svc } = build();
    await expect(svc.findMyAnimeListCalendar()).rejects.toThrow();
  });

  it('throws ServiceUnavailable on non-ok response', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => ({
      ok: false,
      json: async () => ({}),
    })) as any;
    const { svc } = build();
    await expect(svc.findMyAnimeListCalendar()).rejects.toThrow();
  });

  it('throws ServiceUnavailable on invalid payload', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({}),
    })) as any;
    const { svc } = build();
    await expect(svc.findMyAnimeListCalendar()).rejects.toThrow();
  });

  it('parses entries by day with cover/time and skips invalid', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    const payload = {
      data: [
        {
          node: {
            id: 1,
            title: 'A',
            broadcast: { day_of_the_week: 'monday', start_time: '10:00' },
            main_picture: { large: 'L', medium: 'M' },
          },
        },
        {
          node: {
            id: 2,
            title: 'B',
            broadcast: { day_of_the_week: 'tuesday', start_time: 'bad' },
            main_picture: { medium: 'M2' },
          },
        },
        {
          node: { id: 3, title: 'C', broadcast: { day_of_the_week: 'sunday' } },
        },
        {
          node: {
            id: 'x',
            title: 'D',
            broadcast: { day_of_the_week: 'monday' },
          },
        },
        { foo: 'bar' },
        {
          node: { id: 5, title: 'E', broadcast: { day_of_the_week: 'funday' } },
        },
      ],
    };
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => payload,
    })) as any;
    const { svc } = build();
    const res = await svc.findMyAnimeListCalendar('WINTER', '2024');
    expect(res.season).toBe('WINTER');
    expect(res.year).toBe(2024);
    expect(res.byDay[1]!.animes[0]!).toMatchObject({
      id: 1,
      title: 'A',
      coverImage: 'L',
      time: '10:00',
    });
    expect(res.byDay[2]!.animes[0]!).toMatchObject({
      id: 2,
      coverImage: 'M2',
      time: null,
    });
  });

  it('uses current season/year defaults', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [] }),
    })) as any;
    const { svc } = build();
    const res = await svc.findMyAnimeListCalendar();
    expect(res.byDay).toHaveLength(7);
  });

  it('covers currentSeason branches via Date mock', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [] }),
    })) as any;
    for (const month of [0, 3, 6, 9]) {
      const RealDate = Date;
      jest.spyOn(global, 'Date').mockImplementation(() => {
        const d = new RealDate('2024-01-01T00:00:00Z');
        // override getUTCMonth
        (d as any).getUTCMonth = () => month;
        (d as any).getUTCFullYear = () => 2024;
        return d;
      }) as any;
      const { svc } = build();
      await svc.findMyAnimeListCalendar();
      jest.restoreAllMocks();
      // restore fetch
      global.fetch = jest.fn(async () => ({
        ok: true,
        json: async () => ({ data: [] }),
      })) as any;
      process.env.MAL_CLIENT_ID = 'id';
    }
  });

  it('matches catalog animes by malId, deduplicates ids, and returns slug/anilistId', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    delete process.env.SITE_MODE;
    const payload = {
      data: [
        {
          node: {
            id: 100,
            title: 'Cataloged',
            broadcast: { day_of_the_week: 'sunday', start_time: '00:30' },
          },
        },
        {
          node: {
            id: 100,
            title: 'Cataloged Duplicate',
            broadcast: { day_of_the_week: 'monday', start_time: '12:00' },
          },
        },
        {
          node: {
            id: 200,
            title: 'Not In Catalog',
            broadcast: { day_of_the_week: 'sunday', start_time: '23:00' },
          },
        },
      ],
    };
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => payload,
    })) as any;

    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      { malId: 100, anilistId: 9001, slug: 'cataloged-anime' },
    ]);

    const res = await svc.findMyAnimeListCalendar('WINTER', '2026');

    expect(prisma.anime.findMany).toHaveBeenCalledTimes(1);
    const query = prisma.anime.findMany.mock.calls[0][0];
    expect(query.where.malId).toEqual({ in: [100, 200] });
    expect(query.where.published).toBe(true);
    expect(query.where.AND).toBeDefined();
    expect(query.select).toEqual({ malId: true, anilistId: true, slug: true });

    expect(res.byDay[0]!.animes[0]).toMatchObject({
      id: 100,
      slug: 'cataloged-anime',
      anilistId: 9001,
      url: 'https://myanimelist.net/anime/100',
    });
    expect(res.byDay[0]!.animes[1]).toMatchObject({
      id: 200,
      slug: null,
      anilistId: null,
      url: 'https://myanimelist.net/anime/200',
    });
  });

  it('omits adult filter when SITE_MODE is hentai', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    process.env.SITE_MODE = 'hentai';
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        data: [
          {
            node: {
              id: 300,
              title: 'Entry',
              broadcast: { day_of_the_week: 'friday', start_time: '20:00' },
            },
          },
        ],
      }),
    })) as any;

    const { svc, prisma } = build();
    await svc.findMyAnimeListCalendar('SPRING', '2026');

    const query = prisma.anime.findMany.mock.calls[0][0];
    expect(query.where).toEqual({
      malId: { in: [300] },
      published: true,
    });
  });

  it('matches by optional node.anilist_id when malId is absent from catalog', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    delete process.env.SITE_MODE;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        data: [
          {
            node: {
              id: 400,
              anilist_id: 77777,
              title: 'Anilist Fallback',
              broadcast: { day_of_the_week: 'wednesday', start_time: '18:00' },
            },
          },
        ],
      }),
    })) as any;

    const { svc, prisma } = build();
    prisma.anime.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ anilistId: 77777, slug: 'anilist-fallback' }]);

    const res = await svc.findMyAnimeListCalendar('SUMMER', '2026');

    expect(prisma.anime.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.anime.findMany.mock.calls[1][0].where.anilistId).toEqual({
      in: [77777],
    });
    expect(res.byDay[3]!.animes[0]).toMatchObject({
      id: 400,
      slug: 'anilist-fallback',
      anilistId: 77777,
    });
  });

  it('does not query prisma.anime.findMany when calendar list is empty', async () => {
    process.env.MAL_CLIENT_ID = 'id';
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [] }),
    })) as any;

    const { svc, prisma } = build();
    await svc.findMyAnimeListCalendar('FALL', '2026');

    expect(prisma.anime.findMany).not.toHaveBeenCalled();
  });
});

describe('AnimeService (resolução de slug e deduplicação)', () => {
  function build() {
    const prisma = makePrisma();
    const svc = new AnimeService(prisma as any);
    return { svc, prisma };
  }

  it('prefere registro com anilistId sobre contagem maior de episódios quando equivalentes', async () => {
    const { svc, prisma } = build();
    const withoutAnilist = {
      id: 'dup-no-anilist',
      slug: 'obra-exemplo-2',
      title: 'Obra Exemplo 2',
      anilistId: null,
      episodes: [
        { id: 'e1', number: 1 },
        { id: 'e2', number: 2 },
      ],
    };
    const withAnilist = {
      id: 'canonical-anilist',
      slug: 'obra-exemplo-2nd-season',
      title: 'Obra Exemplo 2nd Season',
      anilistId: 99901,
      episodes: [],
    };
    prisma.anime.findMany.mockResolvedValue([withoutAnilist, withAnilist]);

    const resolved = await svc.findBySlug('obra-exemplo-2');
    expect(resolved.id).toBe('canonical-anilist');

    prisma.anime.findMany.mockResolvedValue([withoutAnilist, withAnilist]);
    const eps = await svc.findEpisodesBySlug('obra-exemplo-2');
    expect(eps).toEqual([]);
  });

  it('nunca cruza entidades com anilistIds conflitantes e respeita o slug exato', async () => {
    const { svc, prisma } = build();
    const otherEntity = {
      id: 'other-entity',
      slug: 'obra-exemplo-season-2',
      title: 'Obra Exemplo 2',
      anilistId: 11111,
      episodes: [{ id: 'e-other', number: 1 }],
    };
    const exactEntity = {
      id: 'exact-entity',
      slug: 'obra-exemplo-2',
      title: 'Obra Exemplo 2',
      anilistId: 22222,
      episodes: [{ id: 'e-exact', number: 1 }],
    };
    prisma.anime.findMany.mockResolvedValue([otherEntity, exactEntity]);

    const resolved = await svc.findBySlug('obra-exemplo-2');
    expect(resolved.id).toBe('exact-entity');

    prisma.anime.findMany.mockResolvedValue([otherEntity, exactEntity]);
    const eps = await svc.findEpisodesBySlug('obra-exemplo-2');
    expect(eps).toEqual([{ id: 'e-exact', number: 1 }]);
  });

  it('resolve ambos os registros com mesmo anilistId preferindo o com mais episódios', async () => {
    const { svc, prisma } = build();
    const fewerEps = {
      id: 'a-few',
      slug: 'obra-exemplo-2',
      title: 'Obra Exemplo 2',
      anilistId: 33333,
      episodes: [{ id: 'e1', number: 1 }],
    };
    const moreEps = {
      id: 'a-more',
      slug: 'obra-exemplo-season-2',
      title: 'Obra Exemplo 2nd Season',
      anilistId: 33333,
      episodes: [
        { id: 'e1', number: 1 },
        { id: 'e2', number: 2 },
      ],
    };
    prisma.anime.findMany.mockResolvedValue([fewerEps, moreEps]);
    expect((await svc.findBySlug('obra-exemplo-2')).id).toBe('a-more');

    prisma.anime.findMany.mockResolvedValue([fewerEps, moreEps]);
    expect(await svc.findEpisodesBySlug('obra-exemplo-2')).toHaveLength(2);
  });

  it('recusa ambiguidade com 404 quando há anilistIds conflitantes e nenhum slug exato', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      {
        id: 'entity-a',
        slug: 'obra-exemplo-season-2',
        title: 'Obra Exemplo 2',
        anilistId: 11111,
        episodes: [{ id: 'e1', number: 1 }],
      },
      {
        id: 'entity-b',
        slug: 'obra-exemplo-2nd-season',
        title: 'Obra Exemplo 2',
        anilistId: 22222,
        episodes: [{ id: 'e2', number: 1 }],
      },
    ]);

    await expect(svc.findBySlug('obra-exemplo-2')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('recusa ambiguidade quando slug exato não tem anilistId e existem dois IDs conflitantes', async () => {
    const { svc, prisma } = build();
    prisma.anime.findMany.mockResolvedValue([
      {
        id: 'exact-no-anilist',
        slug: 'obra-exemplo-2',
        title: 'Obra Exemplo 2',
        anilistId: null,
        episodes: [],
      },
      {
        id: 'entity-a',
        slug: 'obra-exemplo-season-2',
        title: 'Obra Exemplo 2',
        anilistId: 11111,
        episodes: [],
      },
      {
        id: 'entity-b',
        slug: 'obra-exemplo-2nd-season',
        title: 'Obra Exemplo 2',
        anilistId: 22222,
        episodes: [],
      },
    ]);

    await expect(svc.findBySlug('obra-exemplo-2')).rejects.toThrow(
      NotFoundException,
    );
  });
});

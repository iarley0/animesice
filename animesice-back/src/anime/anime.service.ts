import { performance } from 'node:perf_hooks';
import type { RandomDto, TrendsDto } from './discovery.dto';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  Prisma,
  AnimeAliasLocale,
  AnimeFormat,
  AnimeSeason,
  AudioType,
} from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { CatalogSearchEngine } from '@animesice/catalog-search-napi';
import {
  audioCounterpartSlugCandidates,
  resolveAudioCounterpart,
  seasonSlugCandidates,
  selectSeasonRecord,
} from '@/common/anime-slug';
import { toApiAliasLocale } from '@/common/anime-title';
import {
  ADULT_AGE_RATING,
  NON_ADULT_ANIME_FILTERS,
  shouldExcludeAdult,
} from '@/common/adult';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  parsePageParam,
} from '@/common/constants';

/** Limiar de similaridade p/ entrar na busca fuzzy (0–1) — pg_trgm. */
const EPISODE_VIEW_RETENTION_DAYS = 90;
const EPISODE_VIEW_PRUNE_BATCH_SIZE = 5000;
const FUZZY_THRESHOLD = Number(process.env.SEARCH_FUZZY_THRESHOLD ?? 0.35);
/** Query menor que isso usa a busca contains atual (fuzzy é ruído p/ strings curtas). */
const FUZZY_MIN_QUERY_LENGTH = 3;
/** Teto de candidatos retornados pelo ranking fuzzy. */
const FUZZY_MAX_CANDIDATES = 500;
const CALENDAR_DAYS = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];
const MAL_WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

type MyAnimeListCalendarEntry = {
  id: number;
  title: string;
  coverImage: string | null;
  url: string;
  time: string | null;
  slug: string | null;
  anilistId?: number | null;
};

type CatalogSearchMode = 'off' | 'shadow' | 'primary';

function resolveCatalogSearchMode(): CatalogSearchMode {
  const raw = process.env.CATALOG_SEARCH_MODE?.trim().toLowerCase();
  if (raw === 'shadow' || raw === 'primary') return raw;
  return 'off';
}

function elapsedMs(start: number): number {
  return Math.round((performance.now() - start) * 100) / 100;
}

function compareSearchRankings(pgIds: string[], nativeIds: string[]) {
  const pgSet = new Set(pgIds);
  let overlapCount = 0;
  for (const id of nativeIds) {
    if (pgSet.has(id)) overlapCount++;
  }
  const top1Matches = (pgIds[0] ?? null) === (nativeIds[0] ?? null);
  const exactOrderMatch =
    pgIds.length === nativeIds.length &&
    pgIds.every((id, index) => id === nativeIds[index]);
  return {
    pgCount: pgIds.length,
    nativeCount: nativeIds.length,
    overlapCount,
    top1Matches,
    exactOrderMatch,
    diverged: !exactOrderMatch,
  };
}

function logSearchEvent(
  level: 'info' | 'error',
  payload: Record<string, unknown>,
) {
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else console.info(line);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Colunas que os CARDS do frontend consomem (mapeado em src/components/common/
 * AnimeCard). Omitir os TEXT gordos (`synopsis`/`editorial*`) e os arrays que
 * nenhum card renderiza (`studios`/`themes`/`alternativeTitles`/`japaneseTitle`)
 * corta egress do banco por linha. O detalhe (`findBySlug`) mantém
 * todas as colunas — lá `synopsis`/`editorial*` são de fato exibidos.
 */
const CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  coverImage: true,
  rating: true,
  ageRating: true,
  status: true,
  audio: true,
  aliases: {
    select: {
      locale: true,
      title: true,
      isPrimary: true,
    },
    orderBy: [{ isPrimary: 'desc' as const }, { locale: 'asc' as const }],
  },
} satisfies Prisma.AnimeSelect;

/** findAll: cards + BroadcastCard (`bannerImage`) + autocomplete (`year`) + sitemap (`updatedAt`). */
const LIST_SELECT = {
  ...CARD_SELECT,
  bannerImage: true,
  year: true,
  updatedAt: true,
} satisfies Prisma.AnimeSelect;

/** findTrending: também alimenta o hero (sinopse + banner + ano). */
const TRENDING_SELECT = {
  ...CARD_SELECT,
  synopsis: true,
  bannerImage: true,
  year: true,
} satisfies Prisma.AnimeSelect;

export type SortMode = 'recentlyAdded' | 'rating' | 'views' | 'year' | 'title';

export interface AnimeFilterDto {
  page?: string;
  limit?: string;
  search?: string;
  genres?: string;
  status?: string;
  audio?: string;
  format?: string;
  year?: string;
  season?: string;
  ageRating?: string;
  minScore?: string;
  maxScore?: string;
  sort?: string;
  published?: string;
  includeHentai?: string;
}

function buildWhere(filters: AnimeFilterDto): Prisma.AnimeWhereInput {
  const where: Prisma.AnimeWhereInput = {};
  const finite = (value: string, label: string): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed))
      throw new BadRequestException(`${label} inválido.`);
    return parsed;
  };

  if (filters.search) {
    where.OR = [
      { title: { contains: filters.search, mode: 'insensitive' } },
      { japaneseTitle: { contains: filters.search, mode: 'insensitive' } },
      { slug: { contains: filters.search, mode: 'insensitive' } },
      {
        aliases: {
          some: { title: { contains: filters.search, mode: 'insensitive' } },
        },
      },
    ];
  }

  if (filters.genres) {
    const genreSlugs = filters.genres
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (genreSlugs.length) {
      where.genres = { some: { slug: { in: genreSlugs } } };
    }
  }

  if (filters.status) where.status = filters.status;
  if (filters.audio) where.audio = filters.audio as AudioType;
  if (filters.format) where.format = filters.format as AnimeFormat;
  if (filters.year) where.year = Math.trunc(finite(filters.year, 'Ano'));
  if (filters.season) where.season = filters.season as AnimeSeason;
  if (filters.ageRating) where.ageRating = filters.ageRating;

  if (filters.minScore || filters.maxScore) {
    where.rating = {};
    if (filters.minScore)
      where.rating.gte = finite(filters.minScore, 'Nota mínima');
    if (filters.maxScore)
      where.rating.lte = finite(filters.maxScore, 'Nota máxima');
  }

  // Public catalog always shows only published anime.
  // Admin listing uses a separate endpoint (GET /admin/animes).
  where.published = true;

  if (shouldExcludeAdult(filters)) {
    const and = where.AND
      ? Array.isArray(where.AND)
        ? where.AND
        : [where.AND]
      : [];
    where.AND = [...and, ...NON_ADULT_ANIME_FILTERS];
  }

  return where;
}

function buildOrderBy(
  sort: string | undefined,
): Prisma.AnimeOrderByWithRelationInput {
  switch (sort as SortMode | undefined) {
    case 'recentlyAdded':
      return { createdAt: 'desc' };
    case 'views':
      return { episodes: { _count: 'desc' } };
    case 'year':
      return { year: 'desc' };
    case 'title':
      return { title: 'asc' };
    case 'rating':
    default:
      return { rating: 'desc' };
  }
}

@Injectable()
export class AnimeService {
  private searchEngine: CatalogSearchEngine | null = null;
  private searchEngineBuild: Promise<CatalogSearchEngine> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: AnimeFilterDto) {
    const pageNumber = parsePageParam(filters.page, DEFAULT_PAGE);
    const limitNumber = parsePageParam(filters.limit, DEFAULT_PAGE_SIZE);
    const skip = (pageNumber - 1) * limitNumber;
    const where = buildWhere(filters);
    const orderBy = buildOrderBy(filters.sort);

    // Busca fuzzy (pg_trgm): ranking por similaridade (tolera typos e ordem
    // de palavras) com fallback p/ o contains atual quando a extensão não
    // existe ou nada passa do limiar. Nunca quebra a busca — degrada.
    // Pontuação vira espaço antes de tokenizar ("one-piece" vira "one piece");
    // letras/acentos/japonês (\p{L}) são preservados.
    const query = filters.search
      ?.trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .trim();
    let fuzzyIds: string[] | null = null;
    const searchMode = resolveCatalogSearchMode();
    if (query && query.length >= FUZZY_MIN_QUERY_LENGTH) {
      if (searchMode === 'shadow') {
        const pgStart = performance.now();
        try {
          fuzzyIds = await this.fuzzyRankedIds(
            query,
            !shouldExcludeAdult(filters),
          );
        } catch (err) {
          logSearchEvent('error', {
            event: 'catalog_search.fallback',
            mode: 'shadow',
            queryLength: query.length,
            fallback: 'contains',
            pgLatencyMs: elapsedMs(pgStart),
            reason: err instanceof Error ? err.message : String(err),
          });
        }
        const pgLatencyMs = elapsedMs(pgStart);
        if (fuzzyIds !== null) {
          try {
            const engine = await this.getSearchEngine();
            const stats = engine.stats();
            if (!stats.isReady) {
              logSearchEvent('error', {
                event: 'catalog_search.shadow_unavailable',
                mode: 'shadow',
                queryLength: query.length,
                pgLatencyMs,
                nativeDocCount: stats.docCount,
                reason: 'index_not_ready',
              });
            } else {
              const native = this.runNativeSearch(engine, query);
              const comparison = compareSearchRankings(fuzzyIds, native.ids);
              logSearchEvent('info', {
                event: 'catalog_search.shadow',
                mode: 'shadow',
                queryLength: query.length,
                pgLatencyMs,
                nativeLatencyMs: native.latencyMs,
                nativeDocCount: stats.docCount,
                ...comparison,
              });
            }
          } catch (err) {
            logSearchEvent('error', {
              event: 'catalog_search.shadow_error',
              mode: 'shadow',
              queryLength: query.length,
              pgLatencyMs,
              reason: err instanceof Error ? err.message : String(err),
            });
          }
        }
      } else if (searchMode === 'primary') {
        try {
          const engine = await this.getSearchEngine();
          const stats = engine.stats();
          if (!stats.isReady) {
            throw new Error('catalog search index is not ready');
          }
          const native = this.runNativeSearch(engine, query);
          fuzzyIds = native.ids;
          logSearchEvent('info', {
            event: 'catalog_search.primary',
            mode: 'primary',
            queryLength: query.length,
            nativeLatencyMs: native.latencyMs,
            nativeDocCount: stats.docCount,
            nativeCount: native.ids.length,
          });
        } catch (err) {
          const pgStart = performance.now();
          const reason = err instanceof Error ? err.message : String(err);
          try {
            fuzzyIds = await this.fuzzyRankedIds(
              query,
              !shouldExcludeAdult(filters),
            );
            logSearchEvent('error', {
              event: 'catalog_search.fallback',
              mode: 'primary',
              queryLength: query.length,
              fallback: 'postgres',
              pgLatencyMs: elapsedMs(pgStart),
              reason,
            });
          } catch (pgErr) {
            logSearchEvent('error', {
              event: 'catalog_search.fallback',
              mode: 'primary',
              queryLength: query.length,
              fallback: 'contains',
              pgLatencyMs: elapsedMs(pgStart),
              reason,
              pgReason: pgErr instanceof Error ? pgErr.message : String(pgErr),
            });
            fuzzyIds = null;
          }
        }
      } else {
        try {
          fuzzyIds = await this.fuzzyRankedIds(
            query,
            !shouldExcludeAdult(filters),
          );
        } catch (err) {
          console.error(
            '[SEARCH] fuzzy indisponível, usando contains:',
            err instanceof Error ? err.message : String(err),
          );
          fuzzyIds = null;
        }
      }
    }

    // Sem sort explícito, a relevância fuzzy é a ordenação primária. Pagina
    // sobre a lista rankeada (candidatos ∩ demais filtros) preservando a
    // ordem de relevância — antes buscava 1 página por rating e só então
    // reordenava, deixando o match exato (ex.: "Spy x Family") sumir na
    // página 2 quando havia muitos candidatos com score empatado.
    if (fuzzyIds && fuzzyIds.length > 0 && !filters.sort) {
      const { OR: _searchOr, ...baseWhere } = where;
      const filteredIds = await this.prisma.anime.findMany({
        where: { ...baseWhere, id: { in: fuzzyIds } },
        select: { id: true },
      });
      const filteredSet = new Set(filteredIds.map((a) => a.id));
      const ranked = fuzzyIds.filter((id) => filteredSet.has(id));
      const total = ranked.length;
      const pageIds = ranked.slice(skip, skip + limitNumber);

      const animes = pageIds.length
        ? await this.prisma.anime.findMany({
            where: { id: { in: pageIds } },
            select: LIST_SELECT,
          })
        : [];
      const byId = new Map(animes.map((a) => [a.id, a]));
      const data = pageIds
        .map((id) => byId.get(id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a));

      return {
        data,
        meta: {
          total,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(total / limitNumber),
        },
      };
    }

    if (fuzzyIds && fuzzyIds.length > 0) {
      where.id = { in: fuzzyIds };
      delete where.OR; // a fuzzy substitui o OR contains (recall maior)
    }

    const [animes, total] = await this.prisma.$transaction([
      this.prisma.anime.findMany({
        skip,
        take: limitNumber,
        orderBy,
        where,
        select: LIST_SELECT,
      }),
      this.prisma.anime.count({ where }),
    ]);

    return {
      data: animes,
      meta: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    };
  }

  private runNativeSearch(
    engine: CatalogSearchEngine,
    query: string,
  ): { ids: string[]; latencyMs: number } {
    const start = performance.now();
    const hits = JSON.parse(
      engine.search(
        JSON.stringify({
          text: query,
          fuzzy: true,
          limit: FUZZY_MAX_CANDIDATES,
          filter: {},
        }),
      ),
    ) as Array<{ document: { id: string } }>;
    return {
      ids: hits.map((hit) => hit.document.id),
      latencyMs: elapsedMs(start),
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async refreshCatalogSearchIndex() {
    const mode = resolveCatalogSearchMode();
    if (mode === 'off') return;
    try {
      const nextEngine = await this.buildSearchEngine();
      this.searchEngine = nextEngine;
      this.searchEngineBuild = Promise.resolve(nextEngine);
    } catch (err) {
      logSearchEvent('error', {
        event: 'catalog_search.refresh_error',
        mode,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async getSearchEngine(): Promise<CatalogSearchEngine> {
    if (this.searchEngine) return this.searchEngine;
    this.searchEngineBuild ??= this.buildSearchEngine()
      .then((engine) => {
        this.searchEngine = engine;
        return engine;
      })
      .catch((err) => {
        this.searchEngineBuild = null;
        throw err;
      });
    return this.searchEngineBuild;
  }

  private async buildSearchEngine(): Promise<CatalogSearchEngine> {
    const start = performance.now();
    const records = await this.prisma.anime.findMany({
      where: { published: true },
      select: {
        id: true,
        title: true,
        japaneseTitle: true,
        alternativeTitles: true,
        year: true,
        rating: true,
        aliases: { select: { title: true, locale: true, kind: true } },
        genres: { select: { slug: true } },
      },
    });
    const docs = records.map((anime) => ({
      id: anime.id,
      aliases: [
        { value: anime.title, locale: 'pt-BR', kind: 'MAIN' },
        ...(anime.japaneseTitle
          ? [{ value: anime.japaneseTitle, locale: 'ja', kind: 'ALIAS' }]
          : []),
        ...anime.alternativeTitles.map((value) => ({
          value,
          locale: 'en',
          kind: 'ALIAS',
        })),
        ...anime.aliases.map((alias) => ({
          value: alias.title,
          locale: toApiAliasLocale(alias.locale),
          kind: alias.kind,
        })),
      ],
      tags: anime.genres.map((genre) => genre.slug),
      year: anime.year,
      trend: {
        weighted_activity: 0,
        age_hours: 0,
        base_popularity: anime.rating ?? 0,
      },
    }));
    const engine = new CatalogSearchEngine();
    engine.rebuild(JSON.stringify(docs));
    logSearchEvent('info', {
      event: 'catalog_search.rebuild',
      docCount: docs.length,
      buildLatencyMs: elapsedMs(start),
    });
    return engine;
  }

  /**
   * Ranking fuzzy via pg_trgm (word_similarity): a query é tokenizada em
   * palavras e cada palavra é comparada com a MELHOR palavra do título
   * (title/japaneseTitle/alternativeTitles, minúsculas). Isso tolera typos
   * dentro de palavras ("kagua" → Kaguya) e ordem diferente das palavras
   * ("love war kaguya"), onde o similarity() de string inteira falharia
   * (o union de trigramas é dominado pelo título longo).
   *
   * Só candidatos com ao menos uma palavra acima do limiar entram (recall),
   * mas a ordem é por SOMA das similaridades: quem casa TODAS as palavras
   * ("Spy x Family") fica à frente de quem casa só uma ("Triage X" no x).
   * No empate, o similarity() da query inteira desempata — o título exato
   * ("Spy x Family") vence das variantes ("Spy x Family Dublado").
   */
  private async fuzzyRankedIds(
    query: string,
    includeAdult = false,
  ): Promise<string[]> {
    if (includeAdult) {
      const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM (
          SELECT a.id,
            GREATEST(
              word_similarity(w, LOWER(a.title)),
              COALESCE(word_similarity(w, LOWER(a."japaneseTitle")), 0),
              COALESCE(word_similarity(w, LOWER(array_to_string(a."alternativeTitles", ' '))), 0),
              COALESCE(word_similarity(w, LOWER((SELECT string_agg(al.title, ' ') FROM "AnimeAlias" al WHERE al."animeId" = a.id))), 0)
            ) AS ws,
            GREATEST(
              similarity(${query}, LOWER(a.title)),
              COALESCE(similarity(${query}, LOWER(array_to_string(a."alternativeTitles", ' '))), 0),
              COALESCE(similarity(${query}, LOWER((SELECT string_agg(al.title, ' ') FROM "AnimeAlias" al WHERE al."animeId" = a.id))), 0)
            ) AS full_sim
          FROM "Anime" a
          CROSS JOIN LATERAL unnest(string_to_array(LOWER(${query}), ' ')) AS w
          WHERE a.published = true
        ) t
        GROUP BY t.id
        HAVING MAX(t.ws) > ${FUZZY_THRESHOLD}
        ORDER BY SUM(t.ws) DESC, MAX(t.full_sim) DESC, MAX(t.ws) DESC
        LIMIT ${FUZZY_MAX_CANDIDATES}
      `;
      return rows.map((r) => r.id);
    }
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM (
        SELECT a.id,
          GREATEST(
            word_similarity(w, LOWER(a.title)),
            COALESCE(word_similarity(w, LOWER(a."japaneseTitle")), 0),
            COALESCE(word_similarity(w, LOWER(array_to_string(a."alternativeTitles", ' '))), 0),
            COALESCE(word_similarity(w, LOWER((SELECT string_agg(al.title, ' ') FROM "AnimeAlias" al WHERE al."animeId" = a.id))), 0)
          ) AS ws,
          GREATEST(
            similarity(${query}, LOWER(a.title)),
            COALESCE(similarity(${query}, LOWER(array_to_string(a."alternativeTitles", ' '))), 0),
            COALESCE(similarity(${query}, LOWER((SELECT string_agg(al.title, ' ') FROM "AnimeAlias" al WHERE al."animeId" = a.id))), 0)
          ) AS full_sim
        FROM "Anime" a
        CROSS JOIN LATERAL unnest(string_to_array(LOWER(${query}), ' ')) AS w
        WHERE a.published = true
          AND a."ageRating" IS DISTINCT FROM ${ADULT_AGE_RATING}
      ) t
      GROUP BY t.id
      HAVING MAX(t.ws) > ${FUZZY_THRESHOLD}
      ORDER BY SUM(t.ws) DESC, MAX(t.full_sim) DESC, MAX(t.ws) DESC
      LIMIT ${FUZZY_MAX_CANDIDATES}
    `;
    return rows.map((r) => r.id);
  }

  async findBySlug(slug: string) {
    const candidates = seasonSlugCandidates(slug);

    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates }, published: true },
      include: {
        genres: true,
        aliases: {
          where: {
            locale: { in: [AnimeAliasLocale.en, AnimeAliasLocale.ptBR] },
          },
          select: {
            id: true,
            locale: true,
            title: true,
            source: true,
            isPrimary: true,
            kind: true,
          },
          orderBy: [{ isPrimary: 'desc' }, { locale: 'asc' }, { title: 'asc' }],
        },
        episodes: {
          orderBy: { number: 'asc' },
          select: { id: true, number: true, videoUrl: true, embedUrl: true },
        },
        animeSchedules: true,
      },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const counterpartCandidates = audioCounterpartSlugCandidates(
      anime.slug,
      anime.audio,
    );
    const audioCounterpart =
      counterpartCandidates.length > 0
        ? resolveAudioCounterpart(
            anime,
            await this.prisma.anime.findMany({
              where: {
                slug: { in: counterpartCandidates },
                published: true,
                audio:
                  anime.audio === AudioType.DUBLADO
                    ? AudioType.LEGENDADO
                    : AudioType.DUBLADO,
                id: { not: anime.id },
              },
              select: {
                id: true,
                slug: true,
                title: true,
                audio: true,
                anilistId: true,
              },
            }),
          )
        : null;

    return {
      ...anime,
      audioCounterpart,
      aliases: (anime.aliases ?? []).map((alias) => ({
        ...alias,
        locale: toApiAliasLocale(alias.locale),
      })),
    };
  }

  async findEpisodesBySlug(slug: string) {
    const candidates = seasonSlugCandidates(slug);

    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates }, published: true },
      include: {
        episodes: {
          orderBy: { number: 'desc' },
        },
      },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    return anime.episodes;
  }

  async findRelated(slug: string, limit = 6) {
    const candidates = seasonSlugCandidates(slug);
    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates }, published: true },
      include: {
        genres: { select: { id: true } },
        episodes: { select: { id: true } },
      },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const genreIds = anime.genres.map((g) => g.id);
    if (genreIds.length === 0) return [];

    const related = await this.prisma.anime.findMany({
      where: {
        id: { not: anime.id },
        published: true,
        ...(shouldExcludeAdult()
          ? {
              AND: NON_ADULT_ANIME_FILTERS,
            }
          : {}),
        genres: { some: { id: { in: genreIds } } },
      },
      take: Math.min(limit, 12),
      orderBy: { rating: 'desc' },
      select: CARD_SELECT,
    });

    return related;
  }

  async findStats(slug: string) {
    const candidates = seasonSlugCandidates(slug);
    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates }, published: true },
      select: {
        id: true,
        slug: true,
        title: true,
        anilistId: true,
        episodes: { select: { id: true } },
      },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const [favoriteCount, ratingAgg, ratingCount] =
      await this.prisma.$transaction([
        this.prisma.favorite.count({ where: { animeId: anime.id } }),
        this.prisma.rating.aggregate({
          where: { animeId: anime.id },
          _avg: { score: true },
          _min: { score: true },
          _max: { score: true },
        }),
        this.prisma.rating.count({ where: { animeId: anime.id } }),
      ]);

    return {
      favorites: favoriteCount,
      ratingAverage: ratingAgg._avg.score ?? null,
      ratingCount,
      ratingMin: ratingAgg._min.score ?? null,
      ratingMax: ratingAgg._max.score ?? null,
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async pruneEpisodeViews(now = new Date()) {
    const cutoff = new Date(
      now.getTime() - EPISODE_VIEW_RETENTION_DAYS * 86400000,
    );
    let total = 0;
    for (;;) {
      const deleted = await this.prisma.$executeRaw`
        DELETE FROM "EpisodeView"
        WHERE id IN (
          SELECT id FROM "EpisodeView"
          WHERE "createdAt" < ${cutoff}
          ORDER BY "createdAt" ASC
          LIMIT ${EPISODE_VIEW_PRUNE_BATCH_SIZE}
        )`;
      const count = Number(deleted);
      total += count;
      if (count < EPISODE_VIEW_PRUNE_BATCH_SIZE) break;
    }
    return { deleted: total, cutoff };
  }

  async trends({ window, genre, audio }: TrendsDto) {
    const start = new Date(
      Date.now() - { '24h': 1, '7d': 7, '30d': 30 }[window] * 86400000,
    );
    const weights = { views: 1, additions: 4, comments: 2 };
    const metrics = await this.prisma.$queryRaw<
      { id: string; views: number; additions: number; comments: number }[]
    >`
 SELECT id,sum(v)::int views,sum(a)::int additions,sum(c)::int comments FROM (
 SELECT "animeId" id,1 v,0 a,0 c FROM "EpisodeView" WHERE "createdAt">=${start}
 UNION ALL SELECT "animeId",0,1,0 FROM "UserAnimeList" WHERE "createdAt">=${start}
 UNION ALL SELECT "animeId",0,1,0 FROM "Favorite" WHERE "createdAt">=${start}
 UNION ALL SELECT coalesce(c."animeId",e."animeId"),0,0,1 FROM "Comment" c LEFT JOIN "Episode" e ON c."episodeId"=e.id WHERE c.status='VISIBLE' AND c."createdAt">=${start}
 ) events WHERE id IS NOT NULL GROUP BY id`;
    const byId = new Map(metrics.map((row) => [row.id, row]));
    const titles = await this.prisma.anime.findMany({
      where: {
        published: true,
        id: { in: metrics.map((m) => m.id) },
        audio,
        genres: genre ? { some: { slug: genre } } : undefined,
        AND: shouldExcludeAdult() ? NON_ADULT_ANIME_FILTERS : undefined,
      },
      select: CARD_SELECT,
    });
    const data = titles
      .map((anime) => {
        const m = byId.get(anime.id)!;
        return {
          ...anime,
          ...m,
          score:
            m.views * weights.views +
            m.additions * weights.additions +
            m.comments * weights.comments,
        };
      })
      .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug))
      .slice(0, 50);
    return { data, window, start, weights };
  }

  async findRandom(q: RandomDto = {}, userId?: string) {
    const excludeAdult = shouldExcludeAdult();
    const countWhere: Prisma.AnimeWhereInput = excludeAdult
      ? {
          published: true,
          AND: NON_ADULT_ANIME_FILTERS,
        }
      : { published: true };
    if (q.genre) countWhere.genres = { some: { slug: q.genre } };
    if (q.type) countWhere.format = q.type;
    if (q.audio) countWhere.audio = q.audio;
    if (q.minRating) countWhere.rating = { gte: q.minRating };

    const themeTerms = [q.mood, q.tag]
      .map((term) => term?.trim())
      .filter((term): term is string => Boolean(term));
    if (themeTerms.length > 0) {
      const existingAnd = Array.isArray(countWhere.AND)
        ? countWhere.AND
        : countWhere.AND
          ? [countWhere.AND]
          : [];
      countWhere.AND = [
        ...existingAnd,
        ...themeTerms.map((term) => ({
          themes: { has: term },
        })),
      ];
    }

    if (q.minEpisodes !== undefined || q.maxEpisodes !== undefined) {
      countWhere.episodeCount = {
        ...(q.minEpisodes !== undefined
          ? { gte: Math.floor(q.minEpisodes) }
          : {}),
        ...(q.maxEpisodes !== undefined
          ? { lte: Math.floor(q.maxEpisodes) }
          : {}),
      };
    }

    if (q.listSlug) {
      const listFilter: Prisma.CommunityListWhereInput = {
        slug: q.listSlug,
        OR: userId
          ? [
              { isPublic: true },
              { ownerId: userId },
              { collaborators: { some: { userId } } },
            ]
          : [{ isPublic: true }],
      };
      const existingAnd = Array.isArray(countWhere.AND)
        ? countWhere.AND
        : countWhere.AND
          ? [countWhere.AND]
          : [];
      countWhere.AND = [
        ...existingAnd,
        { communityItems: { some: { list: listFilter } } },
      ];
    } else if (q.listMode) {
      if (!userId) {
        throw new UnauthorizedException(
          'Autenticação necessária para filtrar por listMode.',
        );
      }
      const existingAnd = Array.isArray(countWhere.AND)
        ? countWhere.AND
        : countWhere.AND
          ? [countWhere.AND]
          : [];
      if (q.listMode === 'favorites') {
        countWhere.AND = [...existingAnd, { favorites: { some: { userId } } }];
      } else if (q.listMode === 'watchlist') {
        countWhere.AND = [...existingAnd, { animeList: { some: { userId } } }];
      } else if (q.listMode === 'owned') {
        countWhere.AND = [
          ...existingAnd,
          {
            communityItems: {
              some: {
                list: {
                  OR: [
                    { ownerId: userId },
                    { collaborators: { some: { userId } } },
                  ],
                },
              },
            },
          },
        ];
      } else if (q.listMode === 'saved') {
        countWhere.AND = [
          ...existingAnd,
          {
            communityItems: {
              some: {
                list: {
                  saves: { some: { userId } },
                  OR: [
                    { isPublic: true },
                    { ownerId: userId },
                    { collaborators: { some: { userId } } },
                  ],
                },
              },
            },
          },
        ];
      } else if (q.listMode === 'all') {
        countWhere.AND = [
          ...existingAnd,
          {
            OR: [
              { favorites: { some: { userId } } },
              { animeList: { some: { userId } } },
              {
                communityItems: {
                  some: {
                    list: {
                      OR: [
                        { ownerId: userId },
                        { collaborators: { some: { userId } } },
                        {
                          saves: { some: { userId } },
                          isPublic: true,
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
        ];
      }
    }

    if (q.excludeIds) {
      const ids = q.excludeIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(-50);
      if (ids.length > 0) {
        countWhere.id = { notIn: ids };
      }
    }
    if (userId && q.excludeWatched === 'true') {
      countWhere.episodes = { none: { watchHistories: { some: { userId } } } };
      countWhere.animeList = { none: { userId, status: 'COMPLETED' } };
    }
    if (userId && q.excludeInLists === 'true') {
      countWhere.animeList = { none: { userId } };
      countWhere.communityItems = {
        none: {
          list: {
            OR: [{ ownerId: userId }, { collaborators: { some: { userId } } }],
          },
        },
      };
    }
    const count = await this.prisma.anime.count({ where: countWhere });
    if (count === 0) return null;

    const skip = Math.floor(Math.random() * count);
    const [anime] = await this.prisma.anime.findMany({
      where: countWhere,
      skip,
      take: 1,
      select: {
        ...CARD_SELECT,
        format: true,
        synopsis: true,
        genres: true,
        episodes: {
          orderBy: { number: 'asc' },
          take: 1,
          select: { number: true },
        },
      },
    });
    return anime ?? null;
  }

  async findTop(limit = 20) {
    return this.prisma.anime.findMany({
      where: shouldExcludeAdult()
        ? {
            published: true,
            AND: NON_ADULT_ANIME_FILTERS,
          }
        : { published: true },
      orderBy: { rating: 'desc' },
      take: Math.min(limit, 100),
      select: CARD_SELECT,
    });
  }

  async findTrending(limit = 20, sinceDays = 7) {
    const since = new Date();
    since.setDate(since.getDate() - sinceDays);
    const animeWhere: Prisma.AnimeWhereInput = {
      published: true,
      ...(shouldExcludeAdult() ? { AND: NON_ADULT_ANIME_FILTERS } : {}),
    };

    const episodes = await this.prisma.episode.findMany({
      where: { dateModified: { gte: since }, anime: animeWhere },
      select: { animeId: true, views: true },
    });

    const viewsByAnime = new Map<string, number>();
    for (const ep of episodes) {
      viewsByAnime.set(
        ep.animeId,
        (viewsByAnime.get(ep.animeId) ?? 0) + ep.views,
      );
    }

    const ranked = [...viewsByAnime.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id);

    if (ranked.length === 0) {
      return this.findTop(limit);
    }

    const animes = await this.prisma.anime.findMany({
      where: { id: { in: ranked }, ...animeWhere },
      select: TRENDING_SELECT,
    });

    return ranked
      .map((id) => animes.find((a) => a.id === id))
      .filter((a) => a !== undefined);
  }

  async findRecentlyAdded(limit = 20) {
    return this.prisma.anime.findMany({
      where: shouldExcludeAdult()
        ? {
            published: true,
            AND: NON_ADULT_ANIME_FILTERS,
          }
        : { published: true },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
      select: CARD_SELECT,
    });
  }

  async findCalendar(season?: string, year?: string) {
    const where: Prisma.AnimeWhereInput = { published: true };
    if (year) where.year = parseInt(year, 10);
    if (season) where.season = season as AnimeSeason;
    if (shouldExcludeAdult()) {
      where.AND = NON_ADULT_ANIME_FILTERS;
    }

    const animes = await this.prisma.anime.findMany({
      where,
      orderBy: [{ year: 'desc' }, { title: 'asc' }],
      select: {
        ...CARD_SELECT,
        animeSchedules: { select: { dayOfWeek: true, time: true } },
      },
    });

    const byDay: Record<number, typeof animes> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    };
    const unscheduled: typeof animes = [];

    for (const anime of animes) {
      if (anime.animeSchedules.length > 0) {
        for (const sched of anime.animeSchedules) {
          if (sched.dayOfWeek >= 0 && sched.dayOfWeek <= 6) {
            byDay[sched.dayOfWeek]!.push(anime);
          }
        }
      } else {
        unscheduled.push(anime);
      }
    }

    return {
      byDay: [
        { day: 0, label: 'Domingo', animes: byDay[0]! },
        { day: 1, label: 'Segunda', animes: byDay[1]! },
        { day: 2, label: 'Terça', animes: byDay[2]! },
        { day: 3, label: 'Quarta', animes: byDay[3]! },
        { day: 4, label: 'Quinta', animes: byDay[4]! },
        { day: 5, label: 'Sexta', animes: byDay[5]! },
        { day: 6, label: 'Sábado', animes: byDay[6]! },
      ],
      unscheduled,
    };
  }

  async findMyAnimeListCalendar(season?: string, year?: string) {
    const now = new Date();
    const month = now.getUTCMonth();
    const currentSeason =
      month < 2 || month === 11
        ? 'WINTER'
        : month < 5
          ? 'SPRING'
          : month < 8
            ? 'SUMMER'
            : 'FALL';
    const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
    const selectedSeason = season?.toUpperCase() ?? currentSeason;
    const malSeason = seasons.find((candidate) => candidate === selectedSeason);
    if (!malSeason) throw new BadRequestException('Temporada inválida.');

    if (year && !/^\d{4}$/.test(year)) {
      throw new BadRequestException('Ano inválido.');
    }
    const selectedYear = year ? Number(year) : now.getUTCFullYear();
    if (selectedYear < 1900 || selectedYear > now.getUTCFullYear() + 1) {
      throw new BadRequestException('Ano inválido.');
    }

    const clientId = process.env.MAL_CLIENT_ID;
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Calendário do MyAnimeList indisponível.',
      );
    }

    const url = new URL(
      `/v2/anime/season/${selectedYear}/${malSeason.toLowerCase()}`,
      'https://api.myanimelist.net',
    );
    // shortcut: one request covers up to 500 titles; paginate if a season grows beyond that.
    url.searchParams.set('limit', '500');
    url.searchParams.set('fields', 'broadcast,main_picture');

    let payload: unknown;
    try {
      const response = await fetch(url, {
        headers: { 'X-MAL-CLIENT-ID': clientId },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error('MyAnimeList request failed.');
      payload = await response.json();
    } catch {
      throw new ServiceUnavailableException(
        'Não foi possível carregar o calendário do MyAnimeList.',
      );
    }

    if (!isRecord(payload) || !Array.isArray(payload.data)) {
      throw new ServiceUnavailableException(
        'Resposta inválida do MyAnimeList.',
      );
    }

    const byDay = CALENDAR_DAYS.map((label, day) => ({
      day,
      label,
      animes: [] as MyAnimeListCalendarEntry[],
    }));

    type RawMalCalendarEntry = {
      id: number;
      title: string;
      coverImage: string | null;
      time: string | null;
      day: number;
      nodeAnilistId: number | null;
    };
    const rawEntries: RawMalCalendarEntry[] = [];
    const malIdSet = new Set<number>();

    for (const item of payload.data) {
      if (!isRecord(item) || !isRecord(item.node)) continue;
      const node = item.node;
      const id = node.id;
      const title = node.title;
      const broadcast = node.broadcast;
      if (
        typeof id !== 'number' ||
        !Number.isSafeInteger(id) ||
        id < 1 ||
        typeof title !== 'string' ||
        !isRecord(broadcast)
      ) {
        continue;
      }

      const day =
        typeof broadcast.day_of_the_week === 'string'
          ? MAL_WEEKDAYS.indexOf(broadcast.day_of_the_week.toLowerCase())
          : -1;
      if (day < 0) continue;

      const picture = isRecord(node.main_picture) ? node.main_picture : null;
      const coverImage =
        picture && typeof picture.large === 'string'
          ? picture.large
          : picture && typeof picture.medium === 'string'
            ? picture.medium
            : null;
      const time =
        typeof broadcast.start_time === 'string' &&
        /^\d{2}:\d{2}$/.test(broadcast.start_time)
          ? broadcast.start_time
          : null;
      const nodeAnilistId =
        typeof node.anilist_id === 'number' &&
        Number.isSafeInteger(node.anilist_id) &&
        node.anilist_id > 0
          ? node.anilist_id
          : null;

      malIdSet.add(id);
      rawEntries.push({
        id,
        title,
        coverImage,
        time,
        day,
        nodeAnilistId,
      });
    }

    const visibilityFilter: Prisma.AnimeWhereInput = shouldExcludeAdult()
      ? { published: true, AND: NON_ADULT_ANIME_FILTERS }
      : { published: true };

    const byMalId = new Map<
      number,
      { slug: string; anilistId: number | null }
    >();
    const malIds = [...malIdSet];
    if (malIds.length > 0) {
      const catalogMatches = await this.prisma.anime.findMany({
        where: {
          malId: { in: malIds },
          ...visibilityFilter,
        },
        select: { malId: true, anilistId: true, slug: true },
      });
      for (const row of catalogMatches) {
        if (row.malId !== null) {
          byMalId.set(row.malId, {
            slug: row.slug,
            anilistId: row.anilistId,
          });
        }
      }
    }

    const unmatchedAnilistIdSet = new Set<number>();
    for (const entry of rawEntries) {
      if (!byMalId.has(entry.id) && entry.nodeAnilistId !== null) {
        unmatchedAnilistIdSet.add(entry.nodeAnilistId);
      }
    }
    const byAnilistId = new Map<
      number,
      { slug: string; anilistId: number | null }
    >();
    const unmatchedAnilistIds = [...unmatchedAnilistIdSet];
    if (unmatchedAnilistIds.length > 0) {
      const anilistMatches = await this.prisma.anime.findMany({
        where: {
          anilistId: { in: unmatchedAnilistIds },
          ...visibilityFilter,
        },
        select: { anilistId: true, slug: true },
      });
      for (const row of anilistMatches) {
        if (row.anilistId !== null) {
          byAnilistId.set(row.anilistId, {
            slug: row.slug,
            anilistId: row.anilistId,
          });
        }
      }
    }

    for (const entry of rawEntries) {
      const match =
        byMalId.get(entry.id) ??
        (entry.nodeAnilistId !== null
          ? byAnilistId.get(entry.nodeAnilistId)
          : undefined);
      byDay[entry.day]!.animes.push({
        id: entry.id,
        title: entry.title,
        coverImage: entry.coverImage,
        url: `https://myanimelist.net/anime/${entry.id}`,
        time: entry.time,
        slug: match?.slug ?? null,
        anilistId: match?.anilistId ?? entry.nodeAnilistId ?? null,
      });
    }

    for (const day of byDay) {
      day.animes.sort((a, b) =>
        (a.time ?? '99:99').localeCompare(b.time ?? '99:99'),
      );
    }

    return { season: malSeason, year: selectedYear, byDay };
  }
}

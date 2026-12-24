import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { seasonSlugCandidates, selectSeasonRecord } from '@/common/anime-slug';
import { NotificationService } from '@/notification/notification.service';
import {
  AnimeAliasInputDto,
  CreateAnimeDto,
  UpdateAnimeDto,
} from '@/admin/dto/update-anime.dto';
import {
  CreateEpisodeDto,
  UpdateEpisodeDto,
} from '@/admin/dto/update-episode.dto';
import { CreateGenreDto } from '@/admin/dto/create-genre.dto';
import { AniListService, AniListMedia } from '@/admin/anilist.service';
import { ImportAnimeDto } from '@/admin/dto/import-anime.dto';
import {
  AnimeAliasSource,
  AnimeAliasLocale as PrismaAnimeAliasLocale,
  AnimeFormat,
  AnimeSeason,
  AudioType,
} from '@prisma/client';
import { audioTypeFromTitle } from '@/common/anime-audio';
import {
  normalizeAliasTitle,
  normalizeAnimeTitle,
  toApiAliasLocale,
} from '@/common/anime-title';
import { CreateExternalAnimeDto } from '@/admin/dto/create-external-anime.dto';
import { extractJobKey, JOB_TYPE } from '@/watchtower/watchtower.types';
import {
  CreateProfileBackgroundDto,
  UpdateProfileBackgroundDto,
} from '@/admin/dto/profile-background.dto';

/** Candidatos lidos antes do ranking por relevância na busca de animes. */
const ANIME_SEARCH_WINDOW = 200;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly anilistService: AniListService,
    private readonly notificationService: NotificationService,
  ) {}

  // --- Helpers ------------------------------------------------------------

  /** Remove HTML/scripts de texto vindo de fontes externas (anti-XSS). */
  private stripHtml(input: string | null | undefined): string | undefined {
    if (!input) return undefined;
    return input
      .replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ' ')
      .replace(/<|>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private slugify(input: string): string {
    return (
      input
        .toString()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|(?<!-)-+$/g, '')
        .replace(/-{2,}/g, '-')
        .replace(/-(\d+)(st|nd|rd|th)-season(-dublado)?$/, '-$1$3')
        .replace(/-season-(\d+)(-dublado)?$/, '-$1$2')
        .slice(0, 80) || 'anime'
    );
  }

  private async uniqueSlug(base: string): Promise<string> {
    let slug = base;
    let n = 2;
    while (
      await this.prisma.anime.findUnique({
        where: { slug },
        select: { id: true },
      })
    ) {
      slug = `${base}-${n}`;
      n += 1;
    }
    return slug;
  }

  private async findTitleDuplicate(title: string, audio: AudioType) {
    const normalizedTitle = normalizeAnimeTitle(title);
    const candidates = await this.prisma.anime.findMany({
      where: { audio },
    });
    return (
      candidates.find(
        (anime) => normalizeAnimeTitle(anime.title) === normalizedTitle,
      ) ?? null
    );
  }

  /**
   * Normaliza texto para busca tolerante a acentos e tipografia — o catálogo
   * real tem títulos como "PokéOki", "Arbeit Shiyou!! Let’s Arbeit!" e
   * "2×1", que o ILIKE puro não casa quando o admin digita sem acento.
   */
  private foldForSearch(input: string | null | undefined): string {
    return (input ?? '')
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[’‘`´]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/…/g, '...')
      .replace(/[×✕✖]/g, 'x')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Pontuação de relevância: menor é melhor. O catálogo guarda variantes
   * ("… Dublado", "… 2", "… – Hashira Geiko-hen") como animes separados, então
   * ordenar só por `createdAt` escondia o título exato atrás de 10 linhas
   * parecidas — o sintoma clássico de "o anime não aparece na busca".
   */
  private animeRelevance(
    term: string,
    anime: {
      title: string;
      japaneseTitle: string | null;
      slug: string | null;
      alternativeTitles: string[];
      aliases?: Array<{ locale: string; title: string }>;
    },
  ): number {
    let best = Number.MAX_SAFE_INTEGER;
    const consider = (value: string | null | undefined) => {
      if (!value) return;
      const folded = this.foldForSearch(value);
      if (folded === term) best = Math.min(best, 0);
      else if (folded.startsWith(term)) best = Math.min(best, 1);
      else if (folded.split(' ').some((word) => word.startsWith(term)))
        best = Math.min(best, 2);
      else if (folded.includes(term)) best = Math.min(best, 3);
    };
    consider(anime.title);
    consider(anime.japaneseTitle);
    for (const alt of anime.alternativeTitles ?? []) consider(alt);
    for (const alias of anime.aliases ?? []) consider(alias.title);
    // slug é ASCII puro: cobre a busca sem acento ("pokeoki" → "PokéOki").
    if (anime.slug?.includes(term)) best = Math.min(best, 4);
    return best;
  }

  private normalizeAliasInputs(
    aliases?: AnimeAliasInputDto[],
    defaultSource: AnimeAliasSource = AnimeAliasSource.MANUAL,
  ): Array<{
    locale: PrismaAnimeAliasLocale;
    title: string;
    normalizedTitle: string;
    source: AnimeAliasSource;
    kind: 'MAIN' | 'ALIAS';
    isPrimary: boolean;
  }> {
    if (!aliases?.length) return [];
    const seen = new Set<string>();
    const normalized: Array<{
      locale: PrismaAnimeAliasLocale;
      title: string;
      normalizedTitle: string;
      source: AnimeAliasSource;
      kind: 'MAIN' | 'ALIAS';
      isPrimary: boolean;
    }> = [];
    for (const entry of aliases) {
      const title = entry.title?.trim();
      if (!title) continue;
      const locale = {
        en: PrismaAnimeAliasLocale.en,
        'pt-BR': PrismaAnimeAliasLocale.ptBR,
        'ja-Latn': PrismaAnimeAliasLocale.jaLatn,
        ja: PrismaAnimeAliasLocale.ja,
      }[entry.locale];
      const normalizedTitle = normalizeAliasTitle(title);
      const dedupeKey = `${locale}:${normalizedTitle}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      normalized.push({
        locale,
        title,
        normalizedTitle,
        source: defaultSource,
        isPrimary: Boolean(entry.isPrimary),
        kind: entry.isPrimary ? 'MAIN' : 'ALIAS',
      });
    }
    for (const locale of [
      PrismaAnimeAliasLocale.en,
      PrismaAnimeAliasLocale.ptBR,
      PrismaAnimeAliasLocale.jaLatn,
      PrismaAnimeAliasLocale.ja,
    ]) {
      const matching = normalized.filter((item) => item.locale === locale);
      if (matching.length === 0) continue;
      const firstPrimaryIdx = matching.findIndex((item) => item.isPrimary);
      matching.forEach((item, idx) => {
        item.isPrimary =
          firstPrimaryIdx >= 0 ? idx === firstPrimaryIdx : idx === 0;
        item.kind = item.isPrimary ? 'MAIN' : 'ALIAS';
      });
    }
    return normalized;
  }

  // --- Anime -------------------------------------------------------------

  async createAnime(
    dto: CreateAnimeDto,
    aliasSource: AnimeAliasSource = AnimeAliasSource.MANUAL,
  ) {
    const existing = await this.prisma.anime.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException('Slug já existe.');
    }

    // Evita duplicatas por título + áudio (independente de slug).
    const audio = audioTypeFromTitle(dto.title);
    const titleDup = await this.findTitleDuplicate(dto.title.trim(), audio);
    if (titleDup) {
      throw new ConflictException(
        `Anime com mesmo título e áudio já existe (slug: ${titleDup.slug}).`,
      );
    }

    const { genreSlugs, aliases, ...animeFields } = dto;
    const normalizedAliases = this.normalizeAliasInputs(aliases, aliasSource);
    const created = await this.prisma.anime.create({
      data: {
        ...animeFields,
        audio: audioTypeFromTitle(dto.title),
        genres: genreSlugs?.length
          ? { connect: genreSlugs.map((slug) => ({ slug })) }
          : undefined,
        ...(normalizedAliases.length > 0
          ? { aliases: { create: normalizedAliases } }
          : {}),
      },
      include: {
        genres: true,
        aliases: {
          orderBy: [{ isPrimary: 'desc' }, { locale: 'asc' }, { title: 'asc' }],
        },
      },
    });
    return created.aliases
      ? {
          ...created,
          aliases: created.aliases.map((alias) => ({
            ...alias,
            locale: toApiAliasLocale(alias.locale),
          })),
        }
      : created;
  }

  async createExternalAnime(dto: CreateExternalAnimeDto) {
    const url = new URL(dto.url);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    // Detect known sources (MAL / AniList) for auto-fetch; all other hosts are
    // accepted as generic external sources.
    const malMatch =
      host === 'myanimelist.net'
        ? url.pathname.match(/((?:anime|manga))\/(\d+)/i)
        : null;
    const anilistMatch =
      host === 'anilist.co'
        ? url.pathname.match(/((?:anime|manga))\/(\d+)/i)
        : null;

    const isMAL = malMatch !== null;
    const isAniList = anilistMatch !== null;
    const parsedExternalId = isMAL
      ? Number(malMatch[2])
      : isAniList
        ? Number(anilistMatch[2])
        : null;
    const externalId =
      parsedExternalId !== null &&
      Number.isSafeInteger(parsedExternalId) &&
      parsedExternalId > 0
        ? parsedExternalId
        : null;

    // Derive a short source label: MAL, ANILIST, or the bare hostname.
    const externalSource = isMAL ? 'MAL' : isAniList ? 'ANILIST' : host;

    // Deduplicate: for MAL/AniList match by numeric ID; for others match by URL.
    const existing = await this.prisma.anime.findFirst({
      where: {
        OR: [
          { externalSource, externalUrl: dto.url },
          ...(isMAL && externalId !== null ? [{ malId: externalId }] : []),
          ...(isAniList && externalId !== null
            ? [{ anilistId: externalId }]
            : []),
        ],
      },
    });
    if (existing) return existing;

    let title = dto.title?.trim();
    let coverImage = dto.coverImage?.trim();

    // Auto-fetch title/cover from source APIs when possible.
    if (
      isMAL &&
      externalId !== null &&
      (!title || !coverImage) &&
      process.env.MAL_CLIENT_ID
    ) {
      const mediaType =
        malMatch[1]?.toLowerCase() === 'anime' ? 'anime' : 'manga';
      const apiUrl = new URL(
        `/v2/${mediaType}/${externalId}`,
        'https://api.myanimelist.net',
      );
      apiUrl.searchParams.set('fields', 'title,main_picture');
      try {
        const response = await fetch(apiUrl, {
          headers: { 'X-MAL-CLIENT-ID': process.env.MAL_CLIENT_ID },
          signal: AbortSignal.timeout(10_000),
        });
        if (response.ok) {
          const payload = (await response.json()) as {
            title?: string;
            main_picture?: { large?: string; medium?: string };
          };
          title = title || payload.title;
          coverImage =
            coverImage ||
            payload.main_picture?.large ||
            payload.main_picture?.medium;
        }
      } catch (error) {
        if (!title) throw error;
      }
    }

    if (isAniList && externalId !== null && !title) {
      const media = await this.anilistService.fetchMedia(externalId);
      title =
        media.title.english ||
        media.title.romaji ||
        media.title.native ||
        undefined;
      coverImage =
        coverImage ||
        media.coverImage?.extraLarge ||
        media.coverImage?.large ||
        undefined;
    }

    // For generic sources, title is mandatory because there is no auto-fetch.
    if (!title)
      throw new NotFoundException(
        'Título obrigatório para fontes externas que não sejam MAL ou AniList.',
      );

    // Evita duplicatas por título + áudio (independente de slug/fonte).
    const externalAudio = audioTypeFromTitle(title);
    const titleDup = await this.findTitleDuplicate(title.trim(), externalAudio);
    if (titleDup) return titleDup;

    const slug = await this.uniqueSlug(this.slugify(title));
    return this.prisma.anime.create({
      data: {
        slug,
        title,
        coverImage,
        source: 'MANGA',
        externalUrl: dto.url,
        externalSource,
        malId: isMAL && externalId !== null ? externalId : undefined,
        anilistId: isAniList && externalId !== null ? externalId : undefined,
        published: false,
        status: 'FINALIZADO',
        audio: AudioType.LEGENDADO,
      },
    });
  }

  async getAnimeForAdmin(slug: string) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      include: {
        genres: true,
        aliases: {
          orderBy: [{ isPrimary: 'desc' }, { locale: 'asc' }, { title: 'asc' }],
        },
        episodes: {
          select: {
            season: true,
            number: true,
            title: true,
            videoBroken: true,
            videoUrl: true,
            embedUrl: true,
          },
          orderBy: [{ season: 'asc' }, { number: 'asc' }],
        },
        _count: { select: { episodes: true } },
      },
    });
    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const [sourceMappings, recentJobs] = await Promise.all([
      typeof this.prisma.animeSource?.findMany === 'function'
        ? this.prisma.animeSource.findMany({
            where: { animeId: anime.id },
            select: {
              id: true,
              sourceId: true,
              externalUrl: true,
              audio: true,
              confidence: true,
              verifiedAt: true,
              lastError: true,
              updatedAt: true,
            },
            orderBy: [{ sourceId: 'asc' }],
          })
        : Promise.resolve([]),
      typeof this.prisma.watchtowerJob?.findMany === 'function'
        ? this.prisma.watchtowerJob.findMany({
            where: {
              OR: [
                { dedupeKey: { contains: anime.id } },
                { dedupeKey: { contains: anime.slug } },
              ],
            },
            select: {
              id: true,
              type: true,
              dedupeKey: true,
              status: true,
              priority: true,
              attempts: true,
              maxAttempts: true,
              lastError: true,
              updatedAt: true,
            },
            orderBy: [{ updatedAt: 'desc' }],
            take: 15,
          })
        : Promise.resolve([]),
    ]);

    return {
      ...anime,
      aliases: (anime.aliases ?? []).map((alias) => ({
        ...alias,
        locale: toApiAliasLocale(alias.locale),
      })),
      episodes: (anime.episodes ?? []).map((ep) => ({
        season: ep.season,
        number: ep.number,
        title: ep.title,
        videoBroken: Boolean(ep.videoBroken),
        hasVideo: Boolean(ep.videoUrl || ep.embedUrl),
      })),
      sourceMappings,
      recentJobs,
    };
  }

  async updateAnime(slug: string, dto: UpdateAnimeDto) {
    const anime = await this.prisma.anime.findUnique({ where: { slug } });
    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const { genreSlugs, aliases, ...fields } = dto;
    // Convert empty strings to null for clearable optional fields so Prisma
    // actually writes the removal instead of skipping the field entirely.
    const CLEARABLE = [
      'synopsis',
      'posterImage',
      'coverImage',
      'trailerUrl',
      'embedUrl',
      'rating',
      'notes',
    ] as const;
    const data: Prisma.AnimeUpdateInput = {
      ...Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [
          k,
          CLEARABLE.includes(k as (typeof CLEARABLE)[number]) && v === ''
            ? null
            : v,
        ]),
      ),
      audio: audioTypeFromTitle(dto.title ?? anime.title),
    };
    if (dto.published !== undefined) {
      data.catalogUnpublished = false;
      data.catalogAbsentChecks = 0;
      data.catalogAbsenceCheckedAt = null;
    }
    if (genreSlugs !== undefined) {
      data.genres = { set: genreSlugs.map((slug) => ({ slug })) };
    }
    if (aliases !== undefined) {
      data.aliases = {
        deleteMany: {
          locale: {
            in: [PrismaAnimeAliasLocale.en, PrismaAnimeAliasLocale.ptBR],
          },
        },
        create: this.normalizeAliasInputs(aliases, AnimeAliasSource.MANUAL),
      };
    }

    const updated = await this.prisma.anime.update({
      where: { slug },
      data,
      include: {
        genres: true,
        aliases: {
          orderBy: [{ isPrimary: 'desc' }, { locale: 'asc' }, { title: 'asc' }],
        },
      },
    });
    return {
      ...updated,
      aliases: (updated.aliases ?? []).map((alias) => ({
        ...alias,
        locale: toApiAliasLocale(alias.locale),
      })),
    };
  }

  async deleteAnime(slug: string) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      include: { _count: { select: { cards: true } } },
    });
    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }
    if (anime._count?.cards > 0) {
      throw new ConflictException('Anime possui cartas vinculadas.');
    }
    await this.prisma.anime.delete({ where: { slug } });
    return { message: 'Anime removido.' };
  }

  // --- Episode ------------------------------------------------------------

  private async resolveAnimeBySlug(slug: string) {
    const candidates = seasonSlugCandidates(slug);
    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates } },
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
    return anime;
  }

  async createEpisode(slug: string, dto: CreateEpisodeDto) {
    const anime = await this.resolveAnimeBySlug(slug);
    const { season, ...rest } = dto;
    const episode = await this.prisma.episode.create({
      data: { ...rest, season: season ?? 1, animeId: anime.id },
    });

    void this.notificationService
      .notifyNewEpisode(
        anime.id,
        anime.title,
        episode.number,
        anime.slug,
        episode.id,
      )
      .catch(() => undefined);

    return episode;
  }

  async updateEpisode(
    slug: string,
    number: number,
    dto: UpdateEpisodeDto,
    season: number = 1,
  ) {
    const anime = await this.resolveAnimeBySlug(slug);
    const episode = await this.prisma.episode.findUnique({
      where: {
        animeId_season_number: { animeId: anime.id, season, number },
      },
    });
    if (!episode) {
      throw new NotFoundException('Episódio não encontrado.');
    }
    const CLEARABLE_EP = [
      'title',
      'videoUrl',
      'embedUrl',
      'thumbnailUrl',
      'duration',
    ] as const;
    const data: Prisma.EpisodeUpdateInput = Object.fromEntries(
      Object.entries(dto).map(([k, v]) => [
        k,
        CLEARABLE_EP.includes(k as (typeof CLEARABLE_EP)[number]) && v === ''
          ? null
          : v,
      ]),
    );
    const hasMediaUrl =
      (typeof dto.videoUrl === 'string' && dto.videoUrl.trim().length > 0) ||
      (typeof dto.embedUrl === 'string' && dto.embedUrl.trim().length > 0);
    if (hasMediaUrl) {
      data.videoBroken = false;
      data.videoCheckedAt = new Date();
    }
    const updated = await this.prisma.episode.update({
      where: { id: episode.id },
      data,
    });
    if (hasMediaUrl) {
      await this.prisma.anime.updateMany?.({
        where: { id: anime.id, catalogUnpublished: true },
        data: {
          published: true,
          catalogUnpublished: false,
          catalogAbsentChecks: 0,
          catalogAbsenceCheckedAt: null,
        },
      });
      const repairKey = `repair:${anime.id}:${season}:${number}`;
      const extractKey = extractJobKey(anime.id, season, number);
      await this.prisma.watchtowerJob?.updateMany?.({
        where: {
          type: { in: [JOB_TYPE.REPAIR_EPISODE, JOB_TYPE.EXTRACT_EPISODE] },
          dedupeKey: { in: [repairKey, extractKey] },
          status: { in: ['PENDING', 'DEAD'] },
        },
        data: {
          status: 'DONE',
          lockedBy: null,
          lockedAt: null,
          lastError: null,
        },
      });
    }
    return updated;
  }

  async deleteEpisode(slug: string, number: number, season: number = 1) {
    const anime = await this.resolveAnimeBySlug(slug);
    const episode = await this.prisma.episode.findUnique({
      where: {
        animeId_season_number: { animeId: anime.id, season, number },
      },
    });
    if (!episode) {
      throw new NotFoundException('Episódio não encontrado.');
    }
    await this.prisma.episode.delete({ where: { id: episode.id } });
    return { message: 'Episódio removido.' };
  }

  // --- Genre --------------------------------------------------------------

  async createGenre(dto: CreateGenreDto) {
    const existing = await this.prisma.genre.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException('Gênero já existe.');
    }
    return this.prisma.genre.create({ data: dto });
  }

  // --- Profile backgrounds ------------------------------------------------

  adminListProfileBackgrounds() {
    return this.prisma.profileBackground.findMany({
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
  }

  async adminCreateProfileBackground(dto: CreateProfileBackgroundDto) {
    const existing = await this.prisma.profileBackground.findUnique({
      where: { key: dto.key },
    });
    if (existing) {
      throw new ConflictException('Já existe um fundo com esta key.');
    }
    return this.prisma.profileBackground.create({
      data: { ...dto, sort: dto.sort ?? 0 },
    });
  }

  async adminUpdateProfileBackground(
    id: string,
    dto: UpdateProfileBackgroundDto,
  ) {
    await this.prisma.profileBackground.findUniqueOrThrow({ where: { id } });
    return this.prisma.profileBackground.update({ where: { id }, data: dto });
  }

  /**
   * Desabilitar esconde o fundo da galeria sem quebrar os perfis que já o
   * escolheram — o User.profileBackgroundId continua válido e o front segue
   * renderizando. Por isso o admin desativa em vez de apagar.
   */
  async adminDeleteProfileBackground(id: string) {
    const background = await this.prisma.profileBackground.findUniqueOrThrow({
      where: { id },
      select: { _count: { select: { users: true } } },
    });
    if (background._count.users > 0) {
      await this.prisma.profileBackground.update({
        where: { id },
        data: { enabled: false },
      });
      return {
        disabled: true,
        message: 'Fundo em uso por perfis: desabilitado em vez de excluído.',
      };
    }
    await this.prisma.profileBackground.delete({ where: { id } });
    return { deleted: true };
  }

  // --- Import AniList -----------------------------------------------------

  async importFromAniList(dto: ImportAnimeDto) {
    if (dto.anilistId == null && !dto.search) {
      throw new NotFoundException('Informe anilistId ou search.');
    }

    const media: AniListMedia =
      dto.anilistId != null
        ? await this.anilistService.fetchMedia(dto.anilistId)
        : await this.anilistService.searchMedia(dto.search as string);

    const title =
      media.title?.romaji || media.title?.english || media.title?.native || '';
    if (!title) {
      throw new NotFoundException('AniList retornou mídia sem título.');
    }

    const baseSlug = this.slugify(
      media.title?.romaji || media.title?.native || title,
    );
    const slug = await this.uniqueSlug(baseSlug);

    const genreNames = (media.genres ?? []).filter((g): g is string => !!g);
    const genreSlugs = genreNames.map((g) => this.slugify(g));

    // Cria gêneros faltantes antes do connect --------------------------
    if (genreSlugs.length) {
      await Promise.all(
        genreSlugs.map((gSlug, i) =>
          this.prisma.genre.upsert({
            where: { slug: gSlug },
            update: {},
            create: { slug: gSlug, name: genreNames[i] || gSlug },
          }),
        ),
      );
    }

    // Mapeia season string → enum -------------------------------------
    const seasonMap: Record<string, AnimeSeason> = {
      WINTER: AnimeSeason.WINTER,
      SPRING: AnimeSeason.SPRING,
      SUMMER: AnimeSeason.SUMMER,
      FALL: AnimeSeason.FALL,
    };
    const season = media.season ? seasonMap[media.season] : undefined;

    // Mapeia format string → enum --------------------------------------
    const formatMap: Record<string, AnimeFormat> = {
      TV: AnimeFormat.TV,
      MOVIE: AnimeFormat.MOVIE,
      OVA: AnimeFormat.OVA,
      ONA: AnimeFormat.ONA,
      SPECIAL: AnimeFormat.SPECIAL,
      MUSIC: AnimeFormat.MUSIC,
    };
    const format = media.format ? formatMap[media.format] : undefined;

    // Mapeia AniList status → status interno ---------------------------
    // FINISHED / CANCELLED → FINALIZADO | NOT_YET_RELEASED → EM_BREVE
    // RELEASING / HIATUS → LANCAMENTO
    const statusMap: Record<string, string> = {
      FINISHED: 'FINALIZADO',
      CANCELLED: 'FINALIZADO',
      NOT_YET_RELEASED: 'EM_BREVE',
      RELEASING: 'LANCAMENTO',
      HIATUS: 'LANCAMENTO',
    };
    const mappedStatus = media.status ? statusMap[media.status] : undefined;

    // Estúdios de animação ----------------------------------------------
    const studios = (media.studios?.nodes ?? [])
      .filter((s) => s.isAnimationStudio !== false)
      .map((s) => s.name);

    // Datas de estreia/fim ---------------------------------------------
    const releaseDate = media.startDate?.year
      ? new Date(
          media.startDate.year,
          (media.startDate.month ?? 1) - 1,
          media.startDate.day ?? 1,
        )
      : undefined;
    const endDate = media.endDate?.year
      ? new Date(
          media.endDate.year,
          (media.endDate.month ?? 1) - 1,
          media.endDate.day ?? 1,
        )
      : undefined;

    // Títulos alternativos ---------------------------------------------
    const alternativeTitles = [
      media.title?.english,
      media.title?.native,
    ].filter((t): t is string => !!t && t !== title);

    const englishTitle = media.title?.english?.trim();
    const aliases: AnimeAliasInputDto[] =
      englishTitle && englishTitle !== title
        ? [{ locale: 'en', title: englishTitle, isPrimary: true }]
        : [];

    const createDto: CreateAnimeDto = {
      slug,
      title,
      synopsis: this.stripHtml(media.description),
      coverImage:
        media.coverImage?.large ?? media.coverImage?.extraLarge ?? undefined,
      bannerImage: media.bannerImage ?? undefined,
      rating:
        typeof media.averageScore === 'number'
          ? media.averageScore / 10
          : undefined,
      status: mappedStatus ?? 'LANCAMENTO',
      audio: dto.audio ?? AudioType.LEGENDADO,
      ageRating: media.isAdult ? 'A18' : 'A14',
      genreSlugs,
      ...(format ? { format } : {}),
      ...(media.seasonYear ? { year: media.seasonYear } : {}),
      ...(season ? { season } : {}),
      ...(studios.length ? { studios } : {}),
      ...(alternativeTitles.length ? { alternativeTitles } : {}),
      ...(aliases.length ? { aliases } : {}),
      ...(media.title?.native ? { japaneseTitle: media.title.native } : {}),
      ...(media.source ? { source: media.source } : {}),
      ...(releaseDate ? { releaseDate: releaseDate.toISOString() } : {}),
      ...(endDate ? { endDate: endDate.toISOString() } : {}),
      ...(media.episodes ? { episodeCount: media.episodes } : {}),
      published: true,
      anilistId: media.id,
    };

    const anime = await this.createAnime(createDto, AnimeAliasSource.ANILIST);

    return {
      ...anime,
      anilistUrl: `https://anilist.co/anime/${media.id}`,
    };
  }

  // --- Admin overview -----------------------------------------------------

  private static readonly DIACRITIC_FROM =
    'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñÝŸýÿ’‘`´“”–—×✕✖';
  private static readonly DIACRITIC_TO =
    "AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYYyy''''\"\"--xxx";

  private async findAnimeIdsByFoldedAlias(term: string): Promise<string[]> {
    if (typeof this.prisma.$queryRaw !== 'function') return [];
    const escaped = term.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const rows = await this.prisma.$queryRaw<Array<{ animeId: string }>>`
      SELECT DISTINCT al."animeId"
      FROM "AnimeAlias" al
      WHERE LOWER(
        REGEXP_REPLACE(
          REPLACE(
            TRANSLATE(
              al."title",
              ${AdminService.DIACRITIC_FROM},
              ${AdminService.DIACRITIC_TO}
            ),
            '…',
            '...'
          ),
          '\\s+',
          ' ',
          'g'
        )
      ) LIKE ${pattern} ESCAPE '\\'
      LIMIT ${ANIME_SEARCH_WINDOW}
    `;
    return rows.map((row) => row.animeId);
  }

  /**
   * Lista animes para o admin. Com `search`, ordena por relevância (título
   * exato → prefixo → palavra → conteúdo) em vez de `createdAt`, para que o
   * anime procurado apareça no topo do typeahead. `counts: false` omite
   * `genres`/`_count.episodes` — usado pelo autocomplete, que não precisa deles.
   */
  async listAnimesForAdmin(
    page = 1,
    limit = 50,
    search?: string,
    options: {
      counts?: boolean;
      issue?:
        | 'broken_episodes'
        | 'no_episodes'
        | 'catalog_unpublished'
        | 'no_anilist';
    } = {},
  ) {
    const rawSearch = search?.trim().replace(/\s+/g, ' ') ?? '';
    const term = this.foldForSearch(search);
    const aliasesInclude = {
      select: { locale: true, title: true, isPrimary: true },
      orderBy: [{ isPrimary: 'desc' as const }, { locale: 'asc' as const }],
    };
    const include =
      options.counts === false
        ? term
          ? { aliases: aliasesInclude }
          : undefined
        : {
            genres: true,
            aliases: aliasesInclude,
            _count: { select: { episodes: true } },
          };
    const where: Prisma.AnimeWhereInput = {};

    if (options.issue === 'broken_episodes') {
      where.episodes = { some: { videoBroken: true } };
    } else if (options.issue === 'no_episodes') {
      where.episodes = { none: {} };
    } else if (options.issue === 'catalog_unpublished') {
      where.catalogUnpublished = true;
    } else if (options.issue === 'no_anilist') {
      where.anilistId = null;
    }

    if (term) {
      const clauses: Prisma.AnimeWhereInput[] = [
        { title: { contains: term, mode: 'insensitive' } },
        { japaneseTitle: { contains: term, mode: 'insensitive' } },
        // slug é ASCII puro: é o que faz "pokeoki" achar "PokéOki".
        { slug: { contains: term, mode: 'insensitive' } },
        // `has` é igualdade de elemento em text[]; busca parcial dentro do
        // array exigiria raw SQL, então mantemos o título alternativo exato.
        { alternativeTitles: { has: search?.trim() ?? term } },
        {
          aliases: { some: { title: { contains: term, mode: 'insensitive' } } },
        },
      ];
      if (rawSearch && rawSearch.toLowerCase() !== term) {
        clauses.push(
          { title: { contains: rawSearch, mode: 'insensitive' } },
          {
            aliases: {
              some: { title: { contains: rawSearch, mode: 'insensitive' } },
            },
          },
        );
      }
      const foldedAliasAnimeIds = await this.findAnimeIdsByFoldedAlias(term);
      if (foldedAliasAnimeIds.length > 0) {
        clauses.push({ id: { in: foldedAliasAnimeIds } });
      }
      if (/^\d+$/.test(term)) {
        const externalId = Number(term);
        clauses.push({ malId: externalId }, { anilistId: externalId });
      }
      where.OR = clauses;
    }

    const attachBrokenCounts = async <T extends { id: string }>(rows: T[]) => {
      if (
        options.counts === false ||
        rows.length === 0 ||
        typeof this.prisma.episode?.groupBy !== 'function'
      ) {
        return rows;
      }
      const counts = await this.prisma.episode.groupBy({
        by: ['animeId'],
        where: {
          animeId: { in: rows.map((row) => row.id) },
          videoBroken: true,
        },
        _count: true,
      });
      const brokenMap = new Map(counts.map((c) => [c.animeId, c._count]));
      return rows.map((row) => ({
        ...row,
        brokenEpisodes: brokenMap.get(row.id) ?? 0,
      }));
    };

    const remapRowAliases = <
      T extends {
        aliases?: Array<{ locale: string } & Record<string, unknown>>;
      },
    >(
      row: T,
    ): T =>
      Array.isArray(row.aliases)
        ? {
            ...row,
            aliases: row.aliases.map((alias) => ({
              ...alias,
              locale: toApiAliasLocale(alias.locale),
            })),
          }
        : row;

    if (!term) {
      const [animes, total] = await this.prisma.$transaction([
        this.prisma.anime.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          ...(include ? { include } : {}),
        }),
        this.prisma.anime.count({ where }),
      ]);
      const data = (await attachBrokenCounts(animes)).map((row) =>
        remapRowAliases(
          row as typeof row & {
            aliases?: Array<{ locale: string } & Record<string, unknown>>;
          },
        ),
      );
      return {
        data,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    // Janela de candidatos: o ranking é feito em JS para pontuar o título exato,
    // então buscamos uma margem e ordenamos por relevância antes de paginar.
    const candidates = await this.prisma.anime.findMany({
      where,
      take: ANIME_SEARCH_WINDOW,
      orderBy: { createdAt: 'desc' },
      ...(include ? { include } : {}),
    });
    const ranked = candidates
      .map((anime) => ({ anime, rank: this.animeRelevance(term, anime) }))
      .filter((row) => row.rank < Number.MAX_SAFE_INTEGER)
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          a.anime.title.length - b.anime.title.length ||
          a.anime.title.localeCompare(b.anime.title, 'pt-BR'),
      );
    const total = ranked.length;
    const start = (page - 1) * limit;
    const paged = ranked.slice(start, start + limit).map((row) => row.anime);
    const data = (await attachBrokenCounts(paged)).map((row) =>
      remapRowAliases(
        row as typeof row & {
          aliases?: Array<{ locale: string } & Record<string, unknown>>;
        },
      ),
    );
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NON_ADULT_ANIME_FILTERS, shouldExcludeAdult } from '@/common/adult';
import { seasonSlugCandidates, selectSeasonRecord } from '@/common/anime-slug';

@Injectable()
export class EpisodeService {
  constructor(private readonly prisma: PrismaService) {}

  async findByAnimeSlug(slug: string) {
    const candidates = seasonSlugCandidates(slug);
    const matches = await this.prisma.anime.findMany({
      where: { slug: { in: candidates }, published: true },
      include: { episodes: { orderBy: { number: 'asc' } } },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    return anime.episodes;
  }

  async findByAnimeSlugAndNumber(
    slug: string,
    number: number,
    season: number = 1,
    includeUnpublished: boolean = false,
  ) {
    const candidates = seasonSlugCandidates(slug);
    const matches = await this.prisma.anime.findMany({
      where: includeUnpublished
        ? { slug: { in: candidates } }
        : { slug: { in: candidates }, published: true },
      select: {
        id: true,
        slug: true,
        title: true,
        anilistId: true,
        episodes: {
          select: { number: true, season: true },
          orderBy: { number: 'asc' },
        },
      },
    });
    const anime = selectSeasonRecord(matches, slug);

    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const episode = await this.prisma.episode.findUnique({
      where: {
        animeId_season_number: {
          animeId: anime.id,
          season,
          number,
        },
      },
      include: includeUnpublished
        ? {
            anime: true,
            sources: {
              orderBy: { sourceId: 'asc' },
              select: {
                id: true,
                sourceId: true,
                pageUrl: true,
                audio: true,
                verifiedAt: true,
                lastError: true,
              },
            },
          }
        : { anime: true },
    });

    if (!episode) {
      throw new NotFoundException('Episódio não encontrado.');
    }

    // Injeta os números dos episódios no anime para o frontend evitar fetch extra
    (episode.anime as Record<string, unknown>).episodes = anime.episodes;

    return episode;
  }

  async incrementViews(slug: string, number: number, season: number = 1) {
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

    await this.prisma.episode.updateMany({
      where: { animeId: anime.id, season, number },
      data: { views: { increment: 1 } },
    });

    return { message: 'View incrementada.' };
  }

  async findLatest(limit: number = 12) {
    return this.prisma.episode.findMany({
      take: limit,
      orderBy: { updatedAt: 'desc' },
      where: {
        anime: {
          published: true,
          ...(shouldExcludeAdult() ? { AND: NON_ADULT_ANIME_FILTERS } : {}),
        },
      },
      include: { anime: true },
    });
  }
}

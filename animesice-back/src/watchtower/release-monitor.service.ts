/**
 * ReleaseMonitor — p/ cada anime LANCAMENTO com anilistId, compara airingSchedule
 * (AniList) vs episódios no DB. Episódio já deveria ter saído (airingAt <= agora)
 * mas não existe no catálogo → enfileira EXTRACT_EPISODE.
 *
 * Também enfileira SYNC_AIRING (preenche airingSchedule no cache local se precisar).
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { AniListClient } from './anilist-client.service';
import { JobsService } from './jobs.service';
import { extractJobKey, JOB_TYPE, PRIORITY } from './watchtower.types';

@Injectable()
export class ReleaseMonitor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly anilist: AniListClient,
    private readonly jobs: JobsService,
  ) {}

  async checkAll(signal?: AbortSignal): Promise<number> {
    const animes = await this.prisma.anime.findMany({
      where: { status: 'LANCAMENTO', anilistId: { not: null } },
      select: { id: true, slug: true, anilistId: true },
      orderBy: { id: 'asc' },
    });
    const pending: Array<{
      anime: { id: string; slug: string };
      aired: Array<{ episode: number }>;
    }> = [];
    for (const anime of animes) {
      if (signal?.aborted) break;
      if (!anime.anilistId) continue;
      try {
        const schedule = await this.anilist.airingSchedule(anime.anilistId);
        const aired = schedule.filter((s) => s.airingAt * 1000 <= Date.now());
        if (aired.length === 0) continue;
        pending.push({ anime, aired });
      } catch (err) {
        console.error(
          `[WATCHTOWER] release-check falhou ${anime.slug}:`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
    if (pending.length === 0 || signal?.aborted) return 0;

    // Evita N+1: carrega episódios existentes em uma única consulta em lote.
    const existingRows = await this.prisma.episode.findMany({
      where: { animeId: { in: pending.map((p) => p.anime.id) } },
      select: { animeId: true, number: true },
    });
    const haveByAnime = new Map<string, Set<number>>();
    for (const row of existingRows) {
      let set = haveByAnime.get(row.animeId);
      if (!set) {
        set = new Set<number>();
        haveByAnime.set(row.animeId, set);
      }
      set.add(row.number);
    }

    let enqueued = 0;
    for (const { anime, aired } of pending) {
      if (signal?.aborted) break;
      const have = haveByAnime.get(anime.id) ?? new Set<number>();
      for (const ep of aired) {
        if (signal?.aborted) break;
        if (!have.has(ep.episode)) {
          await this.jobs.enqueue({
            type: JOB_TYPE.EXTRACT_EPISODE,
            dedupeKey: extractJobKey(anime.id, 1, ep.episode),
            payload: {
              animeId: anime.id,
              slug: anime.slug,
              episodeNumber: ep.episode,
            },
            // Episódio novo fura a fila de backfill (EXTRACT)
            priority: PRIORITY.EXTRACT_NEW,
          });
          enqueued++;
        }
      }
    }
    return enqueued;
  }

  async checkOne(animeId: string): Promise<number> {
    const anime = await this.prisma.anime.findUnique({
      where: { id: animeId },
      select: { id: true, slug: true, anilistId: true },
    });
    if (!anime || !anime.anilistId) return 0;
    const schedule = await this.anilist.airingSchedule(anime.anilistId);
    const aired = schedule.filter((s) => s.airingAt * 1000 <= Date.now());
    if (aired.length === 0) return 0;

    const existing = await this.prisma.episode.findMany({
      where: { animeId: anime.id },
      select: { number: true },
    });
    const have = new Set(existing.map((e) => e.number));
    let enqueued = 0;
    for (const ep of aired) {
      if (!have.has(ep.episode)) {
        await this.jobs.enqueue({
          type: JOB_TYPE.EXTRACT_EPISODE,
          dedupeKey: extractJobKey(anime.id, 1, ep.episode),
          payload: {
            animeId: anime.id,
            slug: anime.slug,
            episodeNumber: ep.episode,
          },
          // Episódio novo fura a fila de backfill (EXTRACT)
          priority: PRIORITY.EXTRACT_NEW,
        });
        enqueued++;
      }
    }
    return enqueued;
  }
}

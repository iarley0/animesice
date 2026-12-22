import { PrismaClient } from '@prisma/client';
import { normalizeAnimeTitle } from '../src/common/anime-title';

export interface DuplicateAnimeRow {
  id: string;
  slug: string;
  title: string;
  audio: string;
  anilistId: number | null;
  published: boolean;
  episodeCount: number;
  createdAt: Date;
}

export interface DuplicateGroupReport {
  groupKey: string;
  action: 'AUTO_MERGE' | 'REPORT_ONLY_CONFLICT';
  reason: string;
  canonicalId: string | null;
  duplicateIds: string[];
  candidates: Array<{
    id: string;
    slug: string;
    title: string;
    audio: string;
    anilistId: number | null;
    episodeCount: number;
  }>;
}

/**
 * Classifica grupos de duplicatas de forma determinística.
 * - Grupos com mesmo `anilistId` (>1 linha) são candidatos a AUTO_MERGE.
 * - Grupos com mesmo `normalizeAnimeTitle(title)` + mesmo `audio`:
 *   - Se houver >1 `anilistId` distintos não-nulos → REPORT_ONLY_CONFLICT.
 *   - Se exatamente 1 `anilistId` não-nulo ou todos nulos → AUTO_MERGE.
 *   - Escolha do canônico: `anilistId != null` > mais episódios > `createdAt` mais antigo > `id`.
 */
export function buildDuplicateReport(
  rows: DuplicateAnimeRow[],
): DuplicateGroupReport[] {
  const byTitleAudio = new Map<string, DuplicateAnimeRow[]>();
  for (const row of rows) {
    const key = `${normalizeAnimeTitle(row.title)}::${row.audio}`;
    const arr = byTitleAudio.get(key) ?? [];
    arr.push(row);
    byTitleAudio.set(key, arr);
  }

  const reports: DuplicateGroupReport[] = [];
  for (const [groupKey, group] of [...byTitleAudio.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (group.length < 2) continue;

    const distinctAnilistIds = new Set(
      group.map((r) => r.anilistId).filter((id): id is number => id != null),
    );
    const candidates = [...group].sort((a, b) => {
      const aHas = a.anilistId != null ? 1 : 0;
      const bHas = b.anilistId != null ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      if (a.episodeCount !== b.episodeCount)
        return b.episodeCount - a.episodeCount;
      const tDiff = a.createdAt.getTime() - b.createdAt.getTime();
      if (tDiff !== 0) return tDiff;
      return a.id.localeCompare(b.id);
    });

    if (distinctAnilistIds.size > 1) {
      reports.push({
        groupKey,
        action: 'REPORT_ONLY_CONFLICT',
        reason: 'conflicting_anilist_ids',
        canonicalId: null,
        duplicateIds: [],
        candidates: candidates.map((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          audio: c.audio,
          anilistId: c.anilistId,
          episodeCount: c.episodeCount,
        })),
      });
      continue;
    }

    const [canonical, ...duplicates] = candidates;
    reports.push({
      groupKey,
      action: 'AUTO_MERGE',
      reason:
        distinctAnilistIds.size === 1
          ? 'single_anilist_identity'
          : 'unambiguous_title_audio',
      canonicalId: canonical!.id,
      duplicateIds: duplicates.map((d) => d.id),
      candidates: candidates.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        audio: c.audio,
        anilistId: c.anilistId,
        episodeCount: c.episodeCount,
      })),
    });
  }

  return reports;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  try {
    const animes = await prisma.anime.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        audio: true,
        anilistId: true,
        published: true,
        createdAt: true,
        _count: { select: { episodes: true } },
      },
    });
    const rows: DuplicateAnimeRow[] = animes.map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      audio: a.audio,
      anilistId: a.anilistId,
      published: a.published,
      episodeCount: a._count.episodes,
      createdAt: a.createdAt,
    }));

    const report = buildDuplicateReport(rows);
    console.log(
      JSON.stringify(
        {
          mode: apply ? 'APPLY' : 'DRY_RUN',
          totalAnimes: rows.length,
          groupsFound: report.length,
          autoMergeGroups: report.filter((g) => g.action === 'AUTO_MERGE')
            .length,
          conflictGroups: report.filter(
            (g) => g.action === 'REPORT_ONLY_CONFLICT',
          ).length,
          groups: report,
        },
        null,
        2,
      ),
    );

    if (!apply) {
      return;
    }

    // Apply mode is intentionally transactional per group and skips conflicts.
    for (const group of report) {
      if (group.action !== 'AUTO_MERGE' || !group.canonicalId) continue;
      await prisma.$transaction(async (tx) => {
        for (const dupId of group.duplicateIds) {
          // Move episodes only where (canonicalId, season, number) does not collide.
          const dupEpisodes = await tx.episode.findMany({
            where: { animeId: dupId },
            select: { id: true, season: true, number: true },
          });
          for (const ep of dupEpisodes) {
            const existsOnCanonical = await tx.episode.findUnique({
              where: {
                animeId_season_number: {
                  animeId: group.canonicalId!,
                  season: ep.season,
                  number: ep.number,
                },
              },
              select: { id: true },
            });
            if (existsOnCanonical) {
              throw new Error(
                `Colisão de episódio (season=${ep.season}, number=${ep.number}) entre ${dupId} e ${group.canonicalId}; abortando grupo ${group.groupKey} sem perda de dados.`,
              );
            }
            await tx.episode.update({
              where: { id: ep.id },
              data: { animeId: group.canonicalId! },
            });
          }
          // Unpublish duplicate instead of deleting it so original row & FK history remain reversible.
          await tx.anime.update({
            where: { id: dupId },
            data: { published: false },
          });
        }
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

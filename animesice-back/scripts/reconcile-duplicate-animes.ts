import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { normalizeAnimeTitle } from '../src/common/anime-title';

function createPrismaClient(): { prisma: PrismaClient; pool: Pool } {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || '' });
  const adapter = new PrismaPg(pool);
  return { prisma: new PrismaClient({ adapter }), pool };
}

export interface DuplicateAnimeRow {
  id: string;
  slug: string;
  title: string;
  audio: string;
  anilistId: number | null;
  malId?: number | null;
  format?: string | null;
  year?: number | null;
  published: boolean;
  episodeCount: number;
  createdAt: Date;
}

export interface DuplicateGroupReport {
  groupKey: string;
  action: 'AUTO_MERGE' | 'REPORT_ONLY_CONFLICT' | 'SKIP_ALREADY_RECONCILED';
  reason: string;
  canonicalId: string | null;
  duplicateIds: string[];
  candidates: Array<{
    id: string;
    slug: string;
    title: string;
    audio: string;
    anilistId: number | null;
    malId: number | null;
    format: string | null;
    year: number | null;
    published: boolean;
    episodeCount: number;
  }>;
}

/**
 * Classifica grupos de duplicatas de forma determinística e conservadora:
 * - Nunca escolhe um registro `published: false` como canônico quando existe um `published: true`.
 * - Se há conflito de `anilistId`, `malId`, `format` ou `year`, classifica como `REPORT_ONLY_CONFLICT`.
 * - Se apenas um registro está `published: true` e todos os demais estão `published: false` com 0 episódios,
 *   classifica como `SKIP_ALREADY_RECONCILED` (idempotente após merge anterior).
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

    const candidates = [...group].sort((a, b) => {
      const aPub = a.published ? 1 : 0;
      const bPub = b.published ? 1 : 0;
      if (aPub !== bPub) return bPub - aPub;
      const aHas = a.anilistId != null ? 1 : 0;
      const bHas = b.anilistId != null ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      if (a.episodeCount !== b.episodeCount)
        return b.episodeCount - a.episodeCount;
      const tDiff = a.createdAt.getTime() - b.createdAt.getTime();
      if (tDiff !== 0) return tDiff;
      return a.id.localeCompare(b.id);
    });

    const mappedCandidates = candidates.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      audio: c.audio,
      anilistId: c.anilistId,
      malId: c.malId ?? null,
      format: c.format ?? null,
      year: c.year ?? null,
      published: c.published,
      episodeCount: c.episodeCount,
    }));

    const distinctAnilistIds = new Set(
      group.map((r) => r.anilistId).filter((id): id is number => id != null),
    );
    const distinctMalIds = new Set(
      group.map((r) => r.malId).filter((id): id is number => id != null),
    );
    const distinctFormats = new Set(
      group.map((r) => r.format).filter((f): f is string => f != null),
    );
    const distinctYears = new Set(
      group.map((r) => r.year).filter((y): y is number => y != null),
    );

    let conflictReason: string | null = null;
    if (distinctAnilistIds.size > 1) conflictReason = 'conflicting_anilist_ids';
    else if (distinctMalIds.size > 1) conflictReason = 'conflicting_mal_ids';
    else if (distinctFormats.size > 1) conflictReason = 'conflicting_formats';
    else if (distinctYears.size > 1) conflictReason = 'conflicting_years';

    if (conflictReason) {
      reports.push({
        groupKey,
        action: 'REPORT_ONLY_CONFLICT',
        reason: conflictReason,
        canonicalId: null,
        duplicateIds: [],
        candidates: mappedCandidates,
      });
      continue;
    }

    const [canonical, ...duplicates] = candidates;
    const allDuplicatesInactiveAndEmpty = duplicates.every(
      (d) => !d.published && d.episodeCount === 0,
    );
    if (canonical!.published && allDuplicatesInactiveAndEmpty) {
      reports.push({
        groupKey,
        action: 'SKIP_ALREADY_RECONCILED',
        reason: 'duplicates_already_unpublished_and_empty',
        canonicalId: canonical!.id,
        duplicateIds: duplicates.map((d) => d.id),
        candidates: mappedCandidates,
      });
      continue;
    }

    reports.push({
      groupKey,
      action: 'AUTO_MERGE',
      reason:
        distinctAnilistIds.size === 1
          ? 'single_anilist_identity'
          : 'unambiguous_title_audio',
      canonicalId: canonical!.id,
      duplicateIds: duplicates.map((d) => d.id),
      candidates: mappedCandidates,
    });
  }

  return reports;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const { prisma, pool } = createPrismaClient();
  try {
    const animes = await prisma.anime.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        audio: true,
        anilistId: true,
        malId: true,
        format: true,
        year: true,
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
      malId: a.malId,
      format: a.format,
      year: a.year,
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
          skippedGroups: report.filter(
            (g) => g.action === 'SKIP_ALREADY_RECONCILED',
          ).length,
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

    for (const group of report) {
      if (group.action !== 'AUTO_MERGE' || !group.canonicalId) continue;
      await prisma.$transaction(async (tx) => {
        for (const dupId of group.duplicateIds) {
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
          // Reatribui FKs secundárias sem colisão única para o canônico.
          await tx.comment.updateMany({
            where: { animeId: dupId },
            data: { animeId: group.canonicalId! },
          });
          await tx.episodeView.updateMany({
            where: { animeId: dupId },
            data: { animeId: group.canonicalId! },
          });
          await tx.animeSchedule.updateMany({
            where: { animeId: dupId },
            data: { animeId: group.canonicalId! },
          });

          // Verifica FKs com restrição única; se houver colisão ou linha restante, aborta o grupo.
          const [
            favorites,
            ratings,
            listEntries,
            communityItems,
            sources,
            externalIds,
            aliases,
            reviews,
          ] = await Promise.all([
            tx.favorite.count({ where: { animeId: dupId } }),
            tx.rating.count({ where: { animeId: dupId } }),
            tx.userAnimeList.count({ where: { animeId: dupId } }),
            tx.communityListItem.count({ where: { animeId: dupId } }),
            tx.animeSource.count({ where: { animeId: dupId } }),
            tx.animeExternalId.count({ where: { animeId: dupId } }),
            tx.animeAlias.count({ where: { animeId: dupId } }),
            tx.reconciliationReview.count({ where: { animeId: dupId } }),
          ]);
          const nonEmptyUniqueRelations = Object.entries({
            favorite: favorites,
            rating: ratings,
            userAnimeList: listEntries,
            communityListItem: communityItems,
            animeSource: sources,
            animeExternalId: externalIds,
            animeAlias: aliases,
            reconciliationReview: reviews,
          }).filter(([, count]) => count > 0);
          if (nonEmptyUniqueRelations.length > 0) {
            const summary = nonEmptyUniqueRelations
              .map(([rel, count]) => `${rel}=${count}`)
              .join(', ');
            throw new Error(
              `Duplicado ${dupId} possui FKs com restrição única (${summary}); abortando grupo ${group.groupKey} sem perda de dados.`,
            );
          }

          await tx.anime.update({
            where: { id: dupId },
            data: { published: false },
          });
        }
      });
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

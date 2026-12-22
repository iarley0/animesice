import 'dotenv/config';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

export interface ReconcileMergeSnapshot {
  groupKey: string;
  canonicalId: string;
  duplicateId: string;
  timestamp: string;
  canonicalBefore: {
    id: string;
    published: boolean;
    anilistId: number | null;
    malId: number | null;
  };
  canonicalUpdated: {
    anilistId?: number | null;
    malId?: number | null;
  };
  duplicateBefore: {
    id: string;
    published: boolean;
    anilistId: number | null;
    malId: number | null;
  };
  snapshots: {
    episodes: Array<{ id: string; animeId: string; season: number; number: number }>;
    comments: Array<{ id: string; animeId: string | null }>;
    episodeViews: Array<{ id: string; animeId: string }>;
    animeSchedules: Array<{
      id: string;
      animeId: string;
      dayOfWeek: number;
      time: string | null;
      action: 'moved' | 'deleted';
    }>;
    favorites: Array<{
      userId: string;
      animeId: string;
      createdAt: string;
      action: 'moved' | 'deleted';
    }>;
    communityListItems: Array<{
      id: string;
      listId: string;
      animeId: string;
      action: 'moved' | 'deleted';
    }>;
    ratings: Array<{
      userId: string;
      animeId: string;
      score: number;
      updatedAt: string;
      action: 'moved' | 'deleted';
      canonicalBefore?: {
        userId: string;
        animeId: string;
        score: number;
        updatedAt: string;
      };
    }>;
    userAnimeLists: Array<{
      userId: string;
      animeId: string;
      status: string;
      score: number | null;
      notes: string | null;
      episodesWatched: number;
      updatedAt: string;
      action: 'moved' | 'deleted';
      canonicalBefore?: {
        userId: string;
        animeId: string;
        status: string;
        score: number | null;
        notes: string | null;
        episodesWatched: number;
        updatedAt: string;
      };
    }>;
    animeSources: Array<{
      id: string;
      animeId: string;
      sourceId: string;
      externalKey: string | null;
      action: 'moved' | 'deleted';
    }>;
    animeExternalIds: Array<{
      id: string;
      animeId: string;
      provider: string;
      externalId: string;
      relation: string;
      action: 'moved' | 'deleted';
    }>;
    animeAliases: Array<{
      id: string;
      animeId: string;
      locale: string;
      title: string;
      action: 'moved' | 'deleted';
    }>;
    reconciliationReviews: Array<{
      id: string;
      animeId: string;
      provider: string;
      scopeKey: string;
      status: string;
      action: 'moved' | 'deleted';
    }>;
    posts: Array<{ id: string; animeId: string | null }>;
    gachaAnimeRelationCandidateSources: Array<{
      id: string;
      sourceAnimeId: string | null;
    }>;
    gachaAnimeRelationCandidateTargets: Array<{
      id: string;
      targetAnimeId: string | null;
    }>;
    gachaSetAnime: Array<{
      animeId: string;
      gachaSetId: string;
      action: 'moved' | 'deleted';
    }>;
    cardAnimeAppearances: Array<{
      cardId: string;
      animeId: string;
      action: 'moved' | 'deleted';
    }>;
    cards: Array<{ id: string; animeId: string | null }>;
    gachaSetWishlists: Array<{
      id: string;
      userId: string;
      animeId: string | null;
      action: 'moved' | 'deleted';
    }>;
    genres: Array<{ id: string }>;
  };
}

export interface ReconcileAuditLog {
  version: 1;
  mode: 'DRY_RUN' | 'APPLY';
  createdAt: string;
  totalAnimes: number;
  groupsFound: number;
  autoMergeGroups: number;
  skippedGroups: number;
  conflictGroups: number;
  groups: DuplicateGroupReport[];
  appliedMerges: ReconcileMergeSnapshot[];
  runtimeConflicts: Array<{ groupKey: string; duplicateId: string; reason: string }>;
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

class GroupConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GroupConflictError';
  }
}

export async function reconcileDuplicateAnimes(
  prisma: PrismaClient,
  options: { apply?: boolean } = {},
): Promise<ReconcileAuditLog> {
  const apply = Boolean(options.apply);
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
  const auditLog: ReconcileAuditLog = {
    version: 1,
    mode: apply ? 'APPLY' : 'DRY_RUN',
    createdAt: new Date().toISOString(),
    totalAnimes: rows.length,
    groupsFound: report.length,
    autoMergeGroups: report.filter((g) => g.action === 'AUTO_MERGE').length,
    skippedGroups: report.filter((g) => g.action === 'SKIP_ALREADY_RECONCILED')
      .length,
    conflictGroups: report.filter((g) => g.action === 'REPORT_ONLY_CONFLICT')
      .length,
    groups: report,
    appliedMerges: [],
    runtimeConflicts: [],
  };

  if (!apply) {
    return auditLog;
  }

  for (const group of report) {
    if (group.action !== 'AUTO_MERGE' || !group.canonicalId) continue;
    try {
      const groupSnapshots = await prisma.$transaction(async (tx) => {
        const snapshotsOut: ReconcileMergeSnapshot[] = [];
        for (const dupId of group.duplicateIds) {
          const [canonBefore, dupBefore] = await Promise.all([
            tx.anime.findUniqueOrThrow({
              where: { id: group.canonicalId! },
              select: { id: true, published: true, anilistId: true, malId: true },
            }),
            tx.anime.findUniqueOrThrow({
              where: { id: dupId },
              select: { id: true, published: true, anilistId: true, malId: true },
            }),
          ]);

          const snapshot: ReconcileMergeSnapshot = {
            groupKey: group.groupKey,
            canonicalId: group.canonicalId!,
            duplicateId: dupId,
            timestamp: new Date().toISOString(),
            canonicalBefore: { ...canonBefore },
            canonicalUpdated: {},
            duplicateBefore: { ...dupBefore },
            snapshots: {
              episodes: [],
              comments: [],
              episodeViews: [],
              animeSchedules: [],
              favorites: [],
              communityListItems: [],
              ratings: [],
              userAnimeLists: [],
              animeSources: [],
              animeExternalIds: [],
              animeAliases: [],
              reconciliationReviews: [],
              posts: [],
              gachaAnimeRelationCandidateSources: [],
              gachaAnimeRelationCandidateTargets: [],
              gachaSetAnime: [],
              cardAnimeAppearances: [],
              cards: [],
              gachaSetWishlists: [],
              genres: [],
            },
          };

          // 0. Inherit malId / anilistId when canonical is missing it
          const inheritData: { anilistId?: number; malId?: number } = {};
          if (canonBefore.anilistId === null && dupBefore.anilistId !== null) {
            inheritData.anilistId = dupBefore.anilistId;
            snapshot.canonicalUpdated.anilistId = dupBefore.anilistId;
          }
          if (canonBefore.malId === null && dupBefore.malId !== null) {
            inheritData.malId = dupBefore.malId;
            snapshot.canonicalUpdated.malId = dupBefore.malId;
          }
          if (Object.keys(inheritData).length > 0) {
            // Free unique values on duplicate first before setting on canonical
            const clearDup: { anilistId?: null; malId?: null } = {};
            if (inheritData.anilistId !== undefined) clearDup.anilistId = null;
            if (inheritData.malId !== undefined) clearDup.malId = null;
            await tx.anime.update({ where: { id: dupId }, data: clearDup });
            await tx.anime.update({
              where: { id: group.canonicalId! },
              data: inheritData,
            });
          }

          // 1. Episode (@@unique([animeId, season, number]))
          const dupEpisodes = await tx.episode.findMany({
            where: { animeId: dupId },
            select: { id: true, animeId: true, season: true, number: true },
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
              throw new GroupConflictError(
                `Colisão de episódio (season=${ep.season}, number=${ep.number}) entre ${dupId} e ${group.canonicalId}`,
              );
            }
          }
          for (const ep of dupEpisodes) {
            snapshot.snapshots.episodes.push({ ...ep });
            await tx.episode.update({
              where: { id: ep.id },
              data: { animeId: group.canonicalId! },
            });
          }

          // 2. Comment
          const dupComments = await tx.comment.findMany({
            where: { animeId: dupId },
            select: { id: true, animeId: true },
          });
          snapshot.snapshots.comments = dupComments;
          if (dupComments.length > 0) {
            await tx.comment.updateMany({
              where: { animeId: dupId },
              data: { animeId: group.canonicalId! },
            });
          }

          // 3. EpisodeView
          const dupViews = await tx.episodeView.findMany({
            where: { animeId: dupId },
            select: { id: true, animeId: true },
          });
          snapshot.snapshots.episodeViews = dupViews.map((v) => ({
            id: v.id.toString(),
            animeId: v.animeId,
          }));
          if (dupViews.length > 0) {
            await tx.episodeView.updateMany({
              where: { animeId: dupId },
              data: { animeId: group.canonicalId! },
            });
          }

          // 4. AnimeSchedule (@@unique([animeId, dayOfWeek]))
          const dupSchedules = await tx.animeSchedule.findMany({
            where: { animeId: dupId },
          });
          for (const sched of dupSchedules) {
            const canonSched = await tx.animeSchedule.findUnique({
              where: {
                animeId_dayOfWeek: {
                  animeId: group.canonicalId!,
                  dayOfWeek: sched.dayOfWeek,
                },
              },
            });
            if (canonSched) {
              snapshot.snapshots.animeSchedules.push({
                id: sched.id,
                animeId: sched.animeId,
                dayOfWeek: sched.dayOfWeek,
                time: sched.time,
                action: 'deleted',
              });
              await tx.animeSchedule.delete({ where: { id: sched.id } });
            } else {
              snapshot.snapshots.animeSchedules.push({
                id: sched.id,
                animeId: sched.animeId,
                dayOfWeek: sched.dayOfWeek,
                time: sched.time,
                action: 'moved',
              });
              await tx.animeSchedule.update({
                where: { id: sched.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 5. Favorite (@@id([userId, animeId]))
          const dupFavs = await tx.favorite.findMany({
            where: { animeId: dupId },
          });
          for (const fav of dupFavs) {
            const exists = await tx.favorite.findUnique({
              where: {
                userId_animeId: {
                  userId: fav.userId,
                  animeId: group.canonicalId!,
                },
              },
              select: { userId: true },
            });
            if (exists) {
              snapshot.snapshots.favorites.push({
                userId: fav.userId,
                animeId: fav.animeId,
                createdAt: fav.createdAt.toISOString(),
                action: 'deleted',
              });
              await tx.favorite.delete({
                where: {
                  userId_animeId: { userId: fav.userId, animeId: dupId },
                },
              });
            } else {
              snapshot.snapshots.favorites.push({
                userId: fav.userId,
                animeId: fav.animeId,
                createdAt: fav.createdAt.toISOString(),
                action: 'moved',
              });
              await tx.favorite.update({
                where: {
                  userId_animeId: { userId: fav.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 6. CommunityListItem (@@unique([listId, animeId]))
          const dupListItems = await tx.communityListItem.findMany({
            where: { animeId: dupId },
          });
          for (const item of dupListItems) {
            const exists = await tx.communityListItem.findUnique({
              where: {
                listId_animeId: {
                  listId: item.listId,
                  animeId: group.canonicalId!,
                },
              },
              select: { id: true },
            });
            if (exists) {
              snapshot.snapshots.communityListItems.push({
                id: item.id,
                listId: item.listId,
                animeId: item.animeId,
                action: 'deleted',
              });
              await tx.communityListItem.delete({ where: { id: item.id } });
            } else {
              snapshot.snapshots.communityListItems.push({
                id: item.id,
                listId: item.listId,
                animeId: item.animeId,
                action: 'moved',
              });
              await tx.communityListItem.update({
                where: { id: item.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 7. Rating (@@id([userId, animeId])): mantém updatedAt mais recente
          const dupRatings = await tx.rating.findMany({
            where: { animeId: dupId },
          });
          for (const rat of dupRatings) {
            const canonRat = await tx.rating.findUnique({
              where: {
                userId_animeId: {
                  userId: rat.userId,
                  animeId: group.canonicalId!,
                },
              },
            });
            if (canonRat) {
              snapshot.snapshots.ratings.push({
                userId: rat.userId,
                animeId: rat.animeId,
                score: rat.score,
                updatedAt: rat.updatedAt.toISOString(),
                action: 'deleted',
                canonicalBefore: {
                  userId: canonRat.userId,
                  animeId: canonRat.animeId,
                  score: canonRat.score,
                  updatedAt: canonRat.updatedAt.toISOString(),
                },
              });
              if (rat.updatedAt > canonRat.updatedAt) {
                await tx.rating.update({
                  where: {
                    userId_animeId: {
                      userId: canonRat.userId,
                      animeId: canonRat.animeId,
                    },
                  },
                  data: { score: rat.score, updatedAt: rat.updatedAt },
                });
              }
              await tx.rating.delete({
                where: {
                  userId_animeId: { userId: rat.userId, animeId: dupId },
                },
              });
            } else {
              snapshot.snapshots.ratings.push({
                userId: rat.userId,
                animeId: rat.animeId,
                score: rat.score,
                updatedAt: rat.updatedAt.toISOString(),
                action: 'moved',
              });
              await tx.rating.update({
                where: {
                  userId_animeId: { userId: rat.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 8. UserAnimeList (@@id([userId, animeId]))
          const dupUserLists = await tx.userAnimeList.findMany({
            where: { animeId: dupId },
          });
          for (const ul of dupUserLists) {
            const canonUl = await tx.userAnimeList.findUnique({
              where: {
                userId_animeId: {
                  userId: ul.userId,
                  animeId: group.canonicalId!,
                },
              },
            });
            if (canonUl) {
              snapshot.snapshots.userAnimeLists.push({
                userId: ul.userId,
                animeId: ul.animeId,
                status: ul.status,
                score: ul.score,
                notes: ul.notes,
                episodesWatched: ul.episodesWatched,
                updatedAt: ul.updatedAt.toISOString(),
                action: 'deleted',
                canonicalBefore: {
                  userId: canonUl.userId,
                  animeId: canonUl.animeId,
                  status: canonUl.status,
                  score: canonUl.score,
                  notes: canonUl.notes,
                  episodesWatched: canonUl.episodesWatched,
                  updatedAt: canonUl.updatedAt.toISOString(),
                },
              });
              const dupIsNewer = ul.updatedAt > canonUl.updatedAt;
              await tx.userAnimeList.update({
                where: {
                  userId_animeId: {
                    userId: canonUl.userId,
                    animeId: canonUl.animeId,
                  },
                },
                data: {
                  status: dupIsNewer ? ul.status : canonUl.status,
                  score: dupIsNewer ? ul.score : canonUl.score,
                  notes: dupIsNewer ? ul.notes : canonUl.notes,
                  episodesWatched: Math.max(
                    canonUl.episodesWatched,
                    ul.episodesWatched,
                  ),
                  updatedAt: dupIsNewer ? ul.updatedAt : canonUl.updatedAt,
                },
              });
              await tx.userAnimeList.delete({
                where: {
                  userId_animeId: { userId: ul.userId, animeId: dupId },
                },
              });
            } else {
              snapshot.snapshots.userAnimeLists.push({
                userId: ul.userId,
                animeId: ul.animeId,
                status: ul.status,
                score: ul.score,
                notes: ul.notes,
                episodesWatched: ul.episodesWatched,
                updatedAt: ul.updatedAt.toISOString(),
                action: 'moved',
              });
              await tx.userAnimeList.update({
                where: {
                  userId_animeId: { userId: ul.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 9. AnimeSource (@@unique([animeId, sourceId]))
          const dupSources = await tx.animeSource.findMany({
            where: { animeId: dupId },
          });
          for (const src of dupSources) {
            const canonSrc = await tx.animeSource.findUnique({
              where: {
                animeId_sourceId: {
                  animeId: group.canonicalId!,
                  sourceId: src.sourceId,
                },
              },
            });
            if (canonSrc) {
              if (canonSrc.externalKey !== src.externalKey) {
                throw new GroupConflictError(
                  `Conflito de AnimeSource (${src.sourceId}: ${canonSrc.externalKey} vs ${src.externalKey})`,
                );
              }
              snapshot.snapshots.animeSources.push({
                id: src.id,
                animeId: src.animeId,
                sourceId: src.sourceId,
                externalKey: src.externalKey,
                action: 'deleted',
              });
              await tx.animeSource.delete({ where: { id: src.id } });
            } else {
              snapshot.snapshots.animeSources.push({
                id: src.id,
                animeId: src.animeId,
                sourceId: src.sourceId,
                externalKey: src.externalKey,
                action: 'moved',
              });
              await tx.animeSource.update({
                where: { id: src.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 10. AnimeExternalId: preserva chaves distintas, coalescer exatas e valida invariante EXACT/provider
          const dupExtIds = await tx.animeExternalId.findMany({
            where: { animeId: dupId },
          });
          for (const ext of dupExtIds) {
            if (ext.relation === 'EXACT') {
              const conflictingExact = await tx.animeExternalId.findFirst({
                where: {
                  animeId: group.canonicalId!,
                  provider: ext.provider,
                  relation: 'EXACT',
                  externalId: { not: ext.externalId },
                },
                select: { id: true, externalId: true },
              });
              if (conflictingExact) {
                throw new GroupConflictError(
                  `Conflito de AnimeExternalId EXACT (${ext.provider}: ${conflictingExact.externalId} vs ${ext.externalId})`,
                );
              }
            }
            const exactSame = await tx.animeExternalId.findFirst({
              where: {
                animeId: group.canonicalId!,
                provider: ext.provider,
                externalId: ext.externalId,
              },
              select: { id: true },
            });
            if (exactSame) {
              snapshot.snapshots.animeExternalIds.push({
                id: ext.id,
                animeId: ext.animeId,
                provider: ext.provider,
                externalId: ext.externalId,
                relation: ext.relation,
                action: 'deleted',
              });
              await tx.animeExternalId.delete({ where: { id: ext.id } });
            } else {
              snapshot.snapshots.animeExternalIds.push({
                id: ext.id,
                animeId: ext.animeId,
                provider: ext.provider,
                externalId: ext.externalId,
                relation: ext.relation,
                action: 'moved',
              });
              await tx.animeExternalId.update({
                where: { id: ext.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 11. AnimeAlias (@@unique([animeId, locale, title]))
          const dupAliases = await tx.animeAlias.findMany({
            where: { animeId: dupId },
          });
          for (const al of dupAliases) {
            const exists = await tx.animeAlias.findUnique({
              where: {
                animeId_locale_title: {
                  animeId: group.canonicalId!,
                  locale: al.locale,
                  title: al.title,
                },
              },
              select: { id: true },
            });
            if (exists) {
              snapshot.snapshots.animeAliases.push({
                id: al.id,
                animeId: al.animeId,
                locale: al.locale,
                title: al.title,
                action: 'deleted',
              });
              await tx.animeAlias.delete({ where: { id: al.id } });
            } else {
              snapshot.snapshots.animeAliases.push({
                id: al.id,
                animeId: al.animeId,
                locale: al.locale,
                title: al.title,
                action: 'moved',
              });
              await tx.animeAlias.update({
                where: { id: al.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 12. ReconciliationReview
          const dupReviews = await tx.reconciliationReview.findMany({
            where: { animeId: dupId },
          });
          for (const rev of dupReviews) {
            if (rev.status === 'PENDING') {
              const existsPending = await tx.reconciliationReview.findFirst({
                where: {
                  animeId: group.canonicalId!,
                  provider: rev.provider,
                  scopeKey: rev.scopeKey,
                  status: 'PENDING',
                },
                select: { id: true },
              });
              if (existsPending) {
                snapshot.snapshots.reconciliationReviews.push({
                  id: rev.id,
                  animeId: rev.animeId,
                  provider: rev.provider,
                  scopeKey: rev.scopeKey,
                  status: rev.status,
                  action: 'deleted',
                });
                await tx.reconciliationReview.delete({ where: { id: rev.id } });
                continue;
              }
            }
            snapshot.snapshots.reconciliationReviews.push({
              id: rev.id,
              animeId: rev.animeId,
              provider: rev.provider,
              scopeKey: rev.scopeKey,
              status: rev.status,
              action: 'moved',
            });
            await tx.reconciliationReview.update({
              where: { id: rev.id },
              data: { animeId: group.canonicalId! },
            });
          }

          // 13. Post.animeId
          const dupPosts = await tx.post.findMany({
            where: { animeId: dupId },
            select: { id: true, animeId: true },
          });
          snapshot.snapshots.posts = dupPosts;
          if (dupPosts.length > 0) {
            await tx.post.updateMany({
              where: { animeId: dupId },
              data: { animeId: group.canonicalId! },
            });
          }

          // 14. GachaAnimeRelationCandidate (sourceAnimeId / targetAnimeId)
          const dupGachaSources = await tx.gachaAnimeRelationCandidate.findMany({
            where: { sourceAnimeId: dupId },
            select: { id: true, sourceAnimeId: true },
          });
          const dupGachaTargets = await tx.gachaAnimeRelationCandidate.findMany({
            where: { targetAnimeId: dupId },
            select: { id: true, targetAnimeId: true },
          });
          snapshot.snapshots.gachaAnimeRelationCandidateSources = dupGachaSources;
          snapshot.snapshots.gachaAnimeRelationCandidateTargets = dupGachaTargets;
          if (dupGachaSources.length > 0) {
            await tx.gachaAnimeRelationCandidate.updateMany({
              where: { sourceAnimeId: dupId },
              data: { sourceAnimeId: group.canonicalId! },
            });
          }
          if (dupGachaTargets.length > 0) {
            await tx.gachaAnimeRelationCandidate.updateMany({
              where: { targetAnimeId: dupId },
              data: { targetAnimeId: group.canonicalId! },
            });
          }

          // 15. GachaSetAnime (@id animeId)
          const dupSetAnime = await tx.gachaSetAnime.findUnique({
            where: { animeId: dupId },
          });
          if (dupSetAnime) {
            const canonSetAnime = await tx.gachaSetAnime.findUnique({
              where: { animeId: group.canonicalId! },
            });
            if (canonSetAnime) {
              if (canonSetAnime.gachaSetId !== dupSetAnime.gachaSetId) {
                throw new GroupConflictError(
                  `Conflito de GachaSetAnime (${canonSetAnime.gachaSetId} vs ${dupSetAnime.gachaSetId})`,
                );
              }
              snapshot.snapshots.gachaSetAnime.push({
                animeId: dupSetAnime.animeId,
                gachaSetId: dupSetAnime.gachaSetId,
                action: 'deleted',
              });
              await tx.gachaSetAnime.delete({ where: { animeId: dupId } });
            } else {
              snapshot.snapshots.gachaSetAnime.push({
                animeId: dupSetAnime.animeId,
                gachaSetId: dupSetAnime.gachaSetId,
                action: 'moved',
              });
              await tx.gachaSetAnime.update({
                where: { animeId: dupId },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 16. CardAnimeAppearance (@@id([cardId, animeId]))
          const dupCardApps = await tx.cardAnimeAppearance.findMany({
            where: { animeId: dupId },
          });
          for (const app of dupCardApps) {
            const exists = await tx.cardAnimeAppearance.findUnique({
              where: {
                cardId_animeId: {
                  cardId: app.cardId,
                  animeId: group.canonicalId!,
                },
              },
              select: { cardId: true },
            });
            if (exists) {
              snapshot.snapshots.cardAnimeAppearances.push({
                cardId: app.cardId,
                animeId: app.animeId,
                action: 'deleted',
              });
              await tx.cardAnimeAppearance.delete({
                where: {
                  cardId_animeId: { cardId: app.cardId, animeId: dupId },
                },
              });
            } else {
              snapshot.snapshots.cardAnimeAppearances.push({
                cardId: app.cardId,
                animeId: app.animeId,
                action: 'moved',
              });
              await tx.cardAnimeAppearance.update({
                where: {
                  cardId_animeId: { cardId: app.cardId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 17. Card.animeId
          const dupCards = await tx.card.findMany({
            where: { animeId: dupId },
            select: { id: true, animeId: true },
          });
          snapshot.snapshots.cards = dupCards;
          if (dupCards.length > 0) {
            await tx.card.updateMany({
              where: { animeId: dupId },
              data: { animeId: group.canonicalId! },
            });
          }

          // 18. GachaSetWishlist (@@unique([userId, animeId]))
          const dupWishlists = await tx.gachaSetWishlist.findMany({
            where: { animeId: dupId },
            select: { id: true, userId: true, animeId: true },
          });
          for (const w of dupWishlists) {
            const exists = await tx.gachaSetWishlist.findUnique({
              where: {
                userId_animeId: {
                  userId: w.userId,
                  animeId: group.canonicalId!,
                },
              },
              select: { id: true },
            });
            if (exists) {
              snapshot.snapshots.gachaSetWishlists.push({
                ...w,
                action: 'deleted',
              });
              await tx.gachaSetWishlist.delete({ where: { id: w.id } });
            } else {
              snapshot.snapshots.gachaSetWishlists.push({
                ...w,
                action: 'moved',
              });
              await tx.gachaSetWishlist.update({
                where: { id: w.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 19. Genre (M2M implícito)
          const dupWithGenres = await tx.anime.findUnique({
            where: { id: dupId },
            select: { genres: { select: { id: true } } },
          });
          snapshot.snapshots.genres = dupWithGenres?.genres ?? [];
          if (dupWithGenres && dupWithGenres.genres.length > 0) {
            await tx.anime.update({
              where: { id: group.canonicalId! },
              data: {
                genres: {
                  connect: dupWithGenres.genres.map((g) => ({ id: g.id })),
                },
              },
            });
            await tx.anime.update({
              where: { id: dupId },
              data: { genres: { set: [] } },
            });
          }

          await tx.anime.update({
            where: { id: dupId },
            data: { published: false },
          });

          snapshotsOut.push(snapshot);
        }
        return snapshotsOut;
      });
      auditLog.appliedMerges.push(...groupSnapshots);
    } catch (err) {
      if (err instanceof GroupConflictError) {
        auditLog.runtimeConflicts.push({
          groupKey: group.groupKey,
          duplicateId: group.duplicateIds.join(','),
          reason: err.message,
        });
        continue;
      }
      throw err;
    }
  }

  return auditLog;
}

/**
 * Reverte em ordem inversa os merges registrados no auditLog (somente linhas movidas
 * e atributos canônicos/duplicados atualizados; registros coalescidos/deletados
 * permanecem preservados no auditLog para auditoria).
 */
export async function rollbackReconcile(
  prisma: PrismaClient,
  auditLog: ReconcileAuditLog,
): Promise<{ rolledBackMerges: number }> {
  const reversed = [...auditLog.appliedMerges].reverse();
  let rolledBackMerges = 0;

  for (const snap of reversed) {
    await prisma.$transaction(async (tx) => {
      const s = snap.snapshots;

      // Genres
      if (s.genres.length > 0) {
        await tx.anime.update({
          where: { id: snap.duplicateId },
          data: { genres: { connect: s.genres.map((g) => ({ id: g.id })) } },
        });
      }

      // GachaSetWishlist (moved)
      for (const w of s.gachaSetWishlists) {
        if (w.action === 'moved') {
          await tx.gachaSetWishlist.update({
            where: { id: w.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // Card
      for (const c of s.cards) {
        await tx.card.update({
          where: { id: c.id },
          data: { animeId: snap.duplicateId },
        });
      }

      // CardAnimeAppearance (moved)
      for (const app of s.cardAnimeAppearances) {
        if (app.action === 'moved') {
          await tx.cardAnimeAppearance.update({
            where: {
              cardId_animeId: {
                cardId: app.cardId,
                animeId: snap.canonicalId,
              },
            },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // GachaSetAnime (moved)
      for (const gsa of s.gachaSetAnime) {
        if (gsa.action === 'moved') {
          await tx.gachaSetAnime.update({
            where: { animeId: snap.canonicalId },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // GachaAnimeRelationCandidate
      for (const src of s.gachaAnimeRelationCandidateSources) {
        await tx.gachaAnimeRelationCandidate.update({
          where: { id: src.id },
          data: { sourceAnimeId: snap.duplicateId },
        });
      }
      for (const tgt of s.gachaAnimeRelationCandidateTargets) {
        await tx.gachaAnimeRelationCandidate.update({
          where: { id: tgt.id },
          data: { targetAnimeId: snap.duplicateId },
        });
      }

      // Post
      for (const p of s.posts) {
        await tx.post.update({
          where: { id: p.id },
          data: { animeId: snap.duplicateId },
        });
      }

      // ReconciliationReview (moved)
      for (const r of s.reconciliationReviews) {
        if (r.action === 'moved') {
          await tx.reconciliationReview.update({
            where: { id: r.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // AnimeAlias (moved)
      for (const al of s.animeAliases) {
        if (al.action === 'moved') {
          await tx.animeAlias.update({
            where: { id: al.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // AnimeExternalId (moved)
      for (const ext of s.animeExternalIds) {
        if (ext.action === 'moved') {
          await tx.animeExternalId.update({
            where: { id: ext.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // AnimeSource (moved)
      for (const src of s.animeSources) {
        if (src.action === 'moved') {
          await tx.animeSource.update({
            where: { id: src.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // UserAnimeList
      for (const ul of s.userAnimeLists) {
        if (ul.action === 'moved') {
          await tx.userAnimeList.update({
            where: {
              userId_animeId: {
                userId: ul.userId,
                animeId: snap.canonicalId,
              },
            },
            data: { animeId: snap.duplicateId },
          });
        } else if (ul.canonicalBefore) {
          await tx.userAnimeList.update({
            where: {
              userId_animeId: {
                userId: ul.canonicalBefore.userId,
                animeId: ul.canonicalBefore.animeId,
              },
            },
            data: {
              status: ul.canonicalBefore.status as never,
              score: ul.canonicalBefore.score,
              notes: ul.canonicalBefore.notes,
              episodesWatched: ul.canonicalBefore.episodesWatched,
              updatedAt: new Date(ul.canonicalBefore.updatedAt),
            },
          });
        }
      }

      // Rating
      for (const rat of s.ratings) {
        if (rat.action === 'moved') {
          await tx.rating.update({
            where: {
              userId_animeId: {
                userId: rat.userId,
                animeId: snap.canonicalId,
              },
            },
            data: { animeId: snap.duplicateId },
          });
        } else if (rat.canonicalBefore) {
          await tx.rating.update({
            where: {
              userId_animeId: {
                userId: rat.canonicalBefore.userId,
                animeId: rat.canonicalBefore.animeId,
              },
            },
            data: {
              score: rat.canonicalBefore.score,
              updatedAt: new Date(rat.canonicalBefore.updatedAt),
            },
          });
        }
      }

      // CommunityListItem (moved)
      for (const item of s.communityListItems) {
        if (item.action === 'moved') {
          await tx.communityListItem.update({
            where: { id: item.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // Favorite (moved)
      for (const fav of s.favorites) {
        if (fav.action === 'moved') {
          await tx.favorite.update({
            where: {
              userId_animeId: {
                userId: fav.userId,
                animeId: snap.canonicalId,
              },
            },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // AnimeSchedule (moved)
      for (const sched of s.animeSchedules) {
        if (sched.action === 'moved') {
          await tx.animeSchedule.update({
            where: { id: sched.id },
            data: { animeId: snap.duplicateId },
          });
        }
      }

      // EpisodeView
      for (const v of s.episodeViews) {
        await tx.episodeView.update({
          where: { id: BigInt(v.id) },
          data: { animeId: snap.duplicateId },
        });
      }

      // Comment
      for (const c of s.comments) {
        await tx.comment.update({
          where: { id: c.id },
          data: { animeId: snap.duplicateId },
        });
      }

      // Episode
      for (const ep of s.episodes) {
        await tx.episode.update({
          where: { id: ep.id },
          data: { animeId: snap.duplicateId },
        });
      }

      // Restore canonical & duplicate Anime fields
      if (Object.keys(snap.canonicalUpdated).length > 0) {
        await tx.anime.update({
          where: { id: snap.canonicalId },
          data: {
            anilistId: snap.canonicalBefore.anilistId,
            malId: snap.canonicalBefore.malId,
          },
        });
      }
      await tx.anime.update({
        where: { id: snap.duplicateId },
        data: {
          published: snap.duplicateBefore.published,
          anilistId: snap.duplicateBefore.anilistId,
          malId: snap.duplicateBefore.malId,
        },
      });
    });
    rolledBackMerges += 1;
  }

  return { rolledBackMerges };
}

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const apply = process.argv.includes('--apply');
  const auditFile = getArgValue('--audit-file');
  const rollbackFile = getArgValue('--rollback');

  const { prisma, pool } = createPrismaClient();
  try {
    if (rollbackFile) {
      const fullPath = resolve(rollbackFile);
      if (!existsSync(fullPath)) {
        throw new Error(`Arquivo de auditoria não encontrado: ${fullPath}`);
      }
      const auditLog = JSON.parse(
        readFileSync(fullPath, 'utf8'),
      ) as ReconcileAuditLog;
      const result = await rollbackReconcile(prisma, auditLog);
      console.log(JSON.stringify({ mode: 'ROLLBACK', ...result }, null, 2));
      return;
    }

    const auditLog = await reconcileDuplicateAnimes(prisma, { apply });
    const serialized = JSON.stringify(auditLog, null, 2);
    if (auditFile) {
      writeFileSync(resolve(auditFile), serialized, 'utf8');
    }
    console.log(serialized);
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

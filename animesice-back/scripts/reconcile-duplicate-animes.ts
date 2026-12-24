import 'dotenv/config';
import {
  closeSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  writeSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';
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

type JsonRow = Record<string, unknown>;

function toJsonRow(value: unknown): JsonRow {
  return JSON.parse(
    JSON.stringify(value, (_key, val: unknown) =>
      typeof val === 'bigint' ? val.toString() : val,
    ),
  ) as JsonRow;
}

function omitKeys(row: JsonRow, keys: string[]): JsonRow {
  const out: JsonRow = { ...row };
  for (const key of keys) delete out[key];
  return out;
}

function writeAuditDurably(filePath: string, content: string): void {
  const fd = openSync(filePath, 'w');
  try {
    const buffer = Buffer.from(content, 'utf8');
    let offset = 0;
    while (offset < buffer.length) {
      offset += writeSync(fd, buffer, offset, buffer.length - offset);
    }
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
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
  canonicalFullRow?: JsonRow;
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
  duplicateFullRow?: JsonRow;
  snapshots: {
    episodes: Array<{
      id: string;
      animeId: string;
      season: number;
      number: number;
      fullRow?: JsonRow;
    }>;
    comments: Array<{ id: string; animeId: string | null; fullRow?: JsonRow }>;
    episodeViews: Array<{
      id: string;
      animeId: string;
      fullRow?: JsonRow;
    }>;
    animeSchedules: Array<{
      id: string;
      animeId: string;
      dayOfWeek: number;
      time: string | null;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    favorites: Array<{
      userId: string;
      animeId: string;
      createdAt: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    communityListItems: Array<{
      id: string;
      listId: string;
      animeId: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    ratings: Array<{
      userId: string;
      animeId: string;
      score: number;
      updatedAt: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
      canonicalBefore?: {
        userId: string;
        animeId: string;
        score: number;
        updatedAt: string;
      };
      canonicalFullRow?: JsonRow;
    }>;
    userAnimeLists: Array<{
      userId: string;
      animeId: string;
      status: string;
      score: number | null;
      notes: string | null;
      episodesWatched: number;
      rewatchCount: number;
      private: boolean;
      startedAt: string | null;
      completedAt: string | null;
      updatedAt: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
      canonicalBefore?: {
        userId: string;
        animeId: string;
        status: string;
        score: number | null;
        notes: string | null;
        episodesWatched: number;
        rewatchCount: number;
        private: boolean;
        startedAt: string | null;
        completedAt: string | null;
        updatedAt: string;
      };
      canonicalFullRow?: JsonRow;
    }>;
    animeSources: Array<{
      id: string;
      animeId: string;
      sourceId: string;
      externalKey: string | null;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    animeExternalIds: Array<{
      id: string;
      animeId: string;
      provider: string;
      externalId: string;
      relation: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    animeAliases: Array<{
      id: string;
      animeId: string;
      locale: string;
      title: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    reconciliationReviews: Array<{
      id: string;
      animeId: string;
      provider: string;
      scopeKey: string;
      status: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    posts: Array<{ id: string; animeId: string | null; fullRow?: JsonRow }>;
    gachaAnimeRelationCandidateSources: Array<{
      id: string;
      sourceAnimeId: string | null;
      fullRow?: JsonRow;
    }>;
    gachaAnimeRelationCandidateTargets: Array<{
      id: string;
      targetAnimeId: string | null;
      fullRow?: JsonRow;
    }>;
    gachaSetAnime: Array<{
      animeId: string;
      gachaSetId: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    cardAnimeAppearances: Array<{
      cardId: string;
      animeId: string;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    cards: Array<{ id: string; animeId: string | null; fullRow?: JsonRow }>;
    gachaSetWishlists: Array<{
      id: string;
      userId: string;
      animeId: string | null;
      action: 'moved' | 'deleted';
      fullRow?: JsonRow;
    }>;
    genres: Array<{ id: string }>;
    genresCanonical?: Array<{ id: string }>;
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
  runtimeConflicts: Array<{
    groupKey: string;
    duplicateId: string;
    reason: string;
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
      // Classified optimistically; apply() re-validates remaining non-episode refs.
      reports.push({
        groupKey,
        action: 'SKIP_ALREADY_RECONCILED',
        reason: 'duplicates_already_unpublished_and_empty_needs_ref_check',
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

type Tx = Prisma.TransactionClient;

async function countNonEpisodeRefs(
  tx: PrismaClient | Tx,
  animeId: string,
): Promise<number> {
  const [
    comments,
    views,
    schedules,
    favorites,
    listItems,
    ratings,
    userLists,
    sources,
    externalIds,
    aliases,
    reviews,
    posts,
    gachaSrc,
    gachaTgt,
    gachaSetAnime,
    cardApps,
    cards,
    wishlists,
    genreLinks,
  ] = await Promise.all([
    tx.comment.count({ where: { animeId } }),
    tx.episodeView.count({ where: { animeId } }),
    tx.animeSchedule.count({ where: { animeId } }),
    tx.favorite.count({ where: { animeId } }),
    tx.communityListItem.count({ where: { animeId } }),
    tx.rating.count({ where: { animeId } }),
    tx.userAnimeList.count({ where: { animeId } }),
    tx.animeSource.count({ where: { animeId } }),
    tx.animeExternalId.count({ where: { animeId } }),
    tx.animeAlias.count({ where: { animeId } }),
    tx.reconciliationReview.count({ where: { animeId } }),
    tx.post.count({ where: { animeId } }),
    tx.gachaAnimeRelationCandidate.count({ where: { sourceAnimeId: animeId } }),
    tx.gachaAnimeRelationCandidate.count({ where: { targetAnimeId: animeId } }),
    tx.gachaSetAnime.count({ where: { animeId } }),
    tx.cardAnimeAppearance.count({ where: { animeId } }),
    tx.card.count({ where: { animeId } }),
    tx.gachaSetWishlist.count({ where: { animeId } }),
    tx.anime
      .findUnique({
        where: { id: animeId },
        select: { _count: { select: { genres: true } } },
      })
      .then((a) => a?._count.genres ?? 0),
  ]);
  return (
    comments +
    views +
    schedules +
    favorites +
    listItems +
    ratings +
    userLists +
    sources +
    externalIds +
    aliases +
    reviews +
    posts +
    gachaSrc +
    gachaTgt +
    gachaSetAnime +
    cardApps +
    cards +
    wishlists +
    genreLinks
  );
}

export async function reconcileDuplicateAnimes(
  prisma: PrismaClient,
  options: { apply?: boolean; auditFile?: string } = {},
): Promise<ReconcileAuditLog> {
  const apply = Boolean(options.apply);
  const auditFile = options.auditFile;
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

  const persistAudit = () => {
    if (auditFile) {
      writeAuditDurably(resolve(auditFile), JSON.stringify(auditLog, null, 2));
    }
  };
  persistAudit();

  for (const group of report) {
    if (group.action === 'SKIP_ALREADY_RECONCILED' && group.canonicalId) {
      // Re-validate at apply-time: only skip when all duplicates are truly inert.
      let canSkip = true;
      const canonical = await prisma.anime.findUnique({
        where: { id: group.canonicalId },
        select: { published: true },
      });
      if (!canonical?.published) canSkip = false;
      for (const dupId of group.duplicateIds) {
        if (!canSkip) break;
        const dup = await prisma.anime.findUnique({
          where: { id: dupId },
          select: { published: true, _count: { select: { episodes: true } } },
        });
        if (!dup) {
          canSkip = false;
          break;
        }
        if (dup.published || dup._count.episodes > 0) {
          canSkip = false;
          break;
        }
        const refs = await countNonEpisodeRefs(prisma, dupId);
        if (refs > 0) {
          canSkip = false;
          break;
        }
      }
      if (canSkip) {
        continue;
      }
      // Fall through: treat as AUTO_MERGE so remaining refs get reconciled.
      group.action = 'AUTO_MERGE';
      group.reason = 'revalidated_has_remaining_refs_or_unpublished_canonical';
    }
    if (group.action !== 'AUTO_MERGE' || !group.canonicalId) continue;
    try {
      // Phase A: read full before-images (no mutations), persist audit before mutations.
      const groupSnapshots = await prisma.$transaction(
        async (tx) => {
          const snapshotsOut: ReconcileMergeSnapshot[] = [];
          for (const dupId of group.duplicateIds) {
            const [canonBefore, dupBefore] = await Promise.all([
              tx.anime.findUniqueOrThrow({ where: { id: group.canonicalId! } }),
              tx.anime.findUniqueOrThrow({ where: { id: dupId } }),
            ]);

            const snapshot: ReconcileMergeSnapshot = {
              groupKey: group.groupKey,
              canonicalId: group.canonicalId!,
              duplicateId: dupId,
              timestamp: new Date().toISOString(),
              canonicalBefore: {
                id: canonBefore.id,
                published: canonBefore.published,
                anilistId: canonBefore.anilistId,
                malId: canonBefore.malId,
              },
              canonicalFullRow: toJsonRow(canonBefore),
              canonicalUpdated: {},
              duplicateBefore: {
                id: dupBefore.id,
                published: dupBefore.published,
                anilistId: dupBefore.anilistId,
                malId: dupBefore.malId,
              },
              duplicateFullRow: toJsonRow(dupBefore),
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
                genresCanonical: [],
              },
            };

            // Plan inheritance (no writes)
            if (
              canonBefore.anilistId === null &&
              dupBefore.anilistId !== null
            ) {
              snapshot.canonicalUpdated.anilistId = dupBefore.anilistId;
            }
            if (canonBefore.malId === null && dupBefore.malId !== null) {
              snapshot.canonicalUpdated.malId = dupBefore.malId;
            }

            // 1. Episodes
            const dupEpisodes = await tx.episode.findMany({
              where: { animeId: dupId },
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
              snapshot.snapshots.episodes.push({
                id: ep.id,
                animeId: ep.animeId,
                season: ep.season,
                number: ep.number,
                fullRow: toJsonRow(ep),
              });
            }

            // 2. Comments
            snapshot.snapshots.comments = (
              await tx.comment.findMany({ where: { animeId: dupId } })
            ).map((c) => ({
              id: c.id,
              animeId: c.animeId,
              fullRow: toJsonRow(c),
            }));

            // 3. EpisodeViews
            const dupViews = await tx.episodeView.findMany({
              where: { animeId: dupId },
            });
            snapshot.snapshots.episodeViews = dupViews.map((v) => ({
              id: v.id.toString(),
              animeId: v.animeId,
              fullRow: toJsonRow(v),
            }));

            // 4. AnimeSchedule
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
              snapshot.snapshots.animeSchedules.push({
                id: sched.id,
                animeId: sched.animeId,
                dayOfWeek: sched.dayOfWeek,
                time: sched.time,
                action: canonSched ? 'deleted' : 'moved',
                fullRow: toJsonRow(sched),
              });
            }

            // 5. Favorites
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
              snapshot.snapshots.favorites.push({
                userId: fav.userId,
                animeId: fav.animeId,
                createdAt: fav.createdAt.toISOString(),
                action: exists ? 'deleted' : 'moved',
                fullRow: toJsonRow(fav),
              });
            }

            // 6. CommunityListItem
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
              snapshot.snapshots.communityListItems.push({
                id: item.id,
                listId: item.listId,
                animeId: item.animeId,
                action: exists ? 'deleted' : 'moved',
                fullRow: toJsonRow(item),
              });
            }

            // 7. Rating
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
              snapshot.snapshots.ratings.push({
                userId: rat.userId,
                animeId: rat.animeId,
                score: rat.score,
                updatedAt: rat.updatedAt.toISOString(),
                action: canonRat ? 'deleted' : 'moved',
                fullRow: toJsonRow(rat),
                ...(canonRat
                  ? {
                      canonicalBefore: {
                        userId: canonRat.userId,
                        animeId: canonRat.animeId,
                        score: canonRat.score,
                        updatedAt: canonRat.updatedAt.toISOString(),
                      },
                      canonicalFullRow: toJsonRow(canonRat),
                    }
                  : {}),
              });
            }

            // 8. UserAnimeList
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
              snapshot.snapshots.userAnimeLists.push({
                userId: ul.userId,
                animeId: ul.animeId,
                status: ul.status,
                score: ul.score,
                notes: ul.notes,
                episodesWatched: ul.episodesWatched,
                rewatchCount: ul.rewatchCount,
                private: ul.private,
                startedAt: ul.startedAt ? ul.startedAt.toISOString() : null,
                completedAt: ul.completedAt
                  ? ul.completedAt.toISOString()
                  : null,
                updatedAt: ul.updatedAt.toISOString(),
                action: canonUl ? 'deleted' : 'moved',
                fullRow: toJsonRow(ul),
                ...(canonUl
                  ? {
                      canonicalBefore: {
                        userId: canonUl.userId,
                        animeId: canonUl.animeId,
                        status: canonUl.status,
                        score: canonUl.score,
                        notes: canonUl.notes,
                        episodesWatched: canonUl.episodesWatched,
                        rewatchCount: canonUl.rewatchCount,
                        private: canonUl.private,
                        startedAt: canonUl.startedAt
                          ? canonUl.startedAt.toISOString()
                          : null,
                        completedAt: canonUl.completedAt
                          ? canonUl.completedAt.toISOString()
                          : null,
                        updatedAt: canonUl.updatedAt.toISOString(),
                      },
                      canonicalFullRow: toJsonRow(canonUl),
                    }
                  : {}),
              });
            }

            // 9. AnimeSource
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
              if (canonSrc && canonSrc.externalKey !== src.externalKey) {
                throw new GroupConflictError(
                  `Conflito de AnimeSource (${src.sourceId}: ${canonSrc.externalKey} vs ${src.externalKey})`,
                );
              }
              snapshot.snapshots.animeSources.push({
                id: src.id,
                animeId: src.animeId,
                sourceId: src.sourceId,
                externalKey: src.externalKey,
                action: canonSrc ? 'deleted' : 'moved',
                fullRow: toJsonRow(src),
              });
            }

            // 10. AnimeExternalId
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
              snapshot.snapshots.animeExternalIds.push({
                id: ext.id,
                animeId: ext.animeId,
                provider: ext.provider,
                externalId: ext.externalId,
                relation: ext.relation,
                action: exactSame ? 'deleted' : 'moved',
                fullRow: toJsonRow(ext),
              });
            }

            // 11. AnimeAlias
            const dupAliases = await tx.animeAlias.findMany({
              where: { animeId: dupId },
            });
            for (const al of dupAliases) {
              const exists = await tx.animeAlias.findUnique({
                where: {
                  animeId_locale_normalizedTitle: {
                    animeId: group.canonicalId!,
                    locale: al.locale,
                    normalizedTitle: al.normalizedTitle,
                  },
                },
                select: { id: true },
              });
              snapshot.snapshots.animeAliases.push({
                id: al.id,
                animeId: al.animeId,
                locale: al.locale,
                title: al.title,
                action: exists ? 'deleted' : 'moved',
                fullRow: toJsonRow(al),
              });
            }

            // 12. ReconciliationReview
            const dupReviews = await tx.reconciliationReview.findMany({
              where: { animeId: dupId },
            });
            for (const rev of dupReviews) {
              let action: 'moved' | 'deleted' = 'moved';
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
                if (existsPending) action = 'deleted';
              }
              snapshot.snapshots.reconciliationReviews.push({
                id: rev.id,
                animeId: rev.animeId,
                provider: rev.provider,
                scopeKey: rev.scopeKey,
                status: rev.status,
                action,
                fullRow: toJsonRow(rev),
              });
            }

            // 13. Post
            snapshot.snapshots.posts = (
              await tx.post.findMany({ where: { animeId: dupId } })
            ).map((p) => ({
              id: p.id,
              animeId: p.animeId,
              fullRow: toJsonRow(p),
            }));

            // 14. GachaAnimeRelationCandidate
            snapshot.snapshots.gachaAnimeRelationCandidateSources = (
              await tx.gachaAnimeRelationCandidate.findMany({
                where: { sourceAnimeId: dupId },
              })
            ).map((row) => ({
              id: row.id,
              sourceAnimeId: row.sourceAnimeId,
              fullRow: toJsonRow(row),
            }));
            snapshot.snapshots.gachaAnimeRelationCandidateTargets = (
              await tx.gachaAnimeRelationCandidate.findMany({
                where: { targetAnimeId: dupId },
              })
            ).map((row) => ({
              id: row.id,
              targetAnimeId: row.targetAnimeId,
              fullRow: toJsonRow(row),
            }));

            // 15. GachaSetAnime
            const dupSetAnime = await tx.gachaSetAnime.findUnique({
              where: { animeId: dupId },
            });
            if (dupSetAnime) {
              const canonSetAnime = await tx.gachaSetAnime.findUnique({
                where: { animeId: group.canonicalId! },
              });
              if (
                canonSetAnime &&
                canonSetAnime.gachaSetId !== dupSetAnime.gachaSetId
              ) {
                throw new GroupConflictError(
                  `Conflito de GachaSetAnime (${canonSetAnime.gachaSetId} vs ${dupSetAnime.gachaSetId})`,
                );
              }
              snapshot.snapshots.gachaSetAnime.push({
                animeId: dupSetAnime.animeId,
                gachaSetId: dupSetAnime.gachaSetId,
                action: canonSetAnime ? 'deleted' : 'moved',
                fullRow: toJsonRow(dupSetAnime),
              });
            }

            // 16. CardAnimeAppearance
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
              snapshot.snapshots.cardAnimeAppearances.push({
                cardId: app.cardId,
                animeId: app.animeId,
                action: exists ? 'deleted' : 'moved',
                fullRow: toJsonRow(app),
              });
            }

            // 17. Card
            snapshot.snapshots.cards = (
              await tx.card.findMany({ where: { animeId: dupId } })
            ).map((c) => ({
              id: c.id,
              animeId: c.animeId,
              fullRow: toJsonRow(c),
            }));

            // 18. GachaSetWishlist
            const dupWishlists = await tx.gachaSetWishlist.findMany({
              where: { animeId: dupId },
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
              snapshot.snapshots.gachaSetWishlists.push({
                id: w.id,
                userId: w.userId,
                animeId: w.animeId,
                action: exists ? 'deleted' : 'moved',
                fullRow: toJsonRow(w),
              });
            }

            // 19. Genres (captura ambos os lados antes da união)
            const [dupWithGenres, canonWithGenres] = await Promise.all([
              tx.anime.findUnique({
                where: { id: dupId },
                select: { genres: { select: { id: true } } },
              }),
              tx.anime.findUnique({
                where: { id: group.canonicalId! },
                select: { genres: { select: { id: true } } },
              }),
            ]);
            snapshot.snapshots.genres = dupWithGenres?.genres ?? [];
            snapshot.snapshots.genresCanonical = canonWithGenres?.genres ?? [];

            snapshotsOut.push(snapshot);
          }
          return snapshotsOut;
        },
        { timeout: 60_000, maxWait: 10_000 },
      );

      // Persist complete before-images durably BEFORE mutations commit.
      const auditInsertIndex = auditLog.appliedMerges.length;
      auditLog.appliedMerges.push(...groupSnapshots);
      persistAudit();

      // Phase B: apply mutations using the captured snapshots.
      try {
        await prisma.$transaction(
          async (tx) => {
            for (const snap of groupSnapshots) {
              // 0. inherit ids
              if (Object.keys(snap.canonicalUpdated).length > 0) {
                const clearDup: { anilistId?: null; malId?: null } = {};
                if (snap.canonicalUpdated.anilistId !== undefined)
                  clearDup.anilistId = null;
                if (snap.canonicalUpdated.malId !== undefined)
                  clearDup.malId = null;
                if (Object.keys(clearDup).length > 0)
                  await tx.anime.update({
                    where: { id: snap.duplicateId },
                    data: clearDup,
                  });
                await tx.anime.update({
                  where: { id: snap.canonicalId },
                  data: snap.canonicalUpdated,
                });
              }

              // 1. Episodes
              for (const ep of snap.snapshots.episodes) {
                await tx.episode.update({
                  where: { id: ep.id },
                  data: { animeId: snap.canonicalId },
                });
              }
              // 2. Comments
              if (snap.snapshots.comments.length > 0)
                await tx.comment.updateMany({
                  where: { animeId: snap.duplicateId },
                  data: { animeId: snap.canonicalId },
                });
              // 3. EpisodeViews
              if (snap.snapshots.episodeViews.length > 0)
                await tx.episodeView.updateMany({
                  where: { animeId: snap.duplicateId },
                  data: { animeId: snap.canonicalId },
                });
              // 4. AnimeSchedule
              for (const sched of snap.snapshots.animeSchedules) {
                if (sched.action === 'deleted')
                  await tx.animeSchedule.delete({ where: { id: sched.id } });
                else
                  await tx.animeSchedule.update({
                    where: { id: sched.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 5. Favorites
              for (const fav of snap.snapshots.favorites) {
                if (fav.action === 'deleted')
                  await tx.favorite.delete({
                    where: {
                      userId_animeId: {
                        userId: fav.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                  });
                else
                  await tx.favorite.update({
                    where: {
                      userId_animeId: {
                        userId: fav.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 6. CommunityListItem
              for (const item of snap.snapshots.communityListItems) {
                if (item.action === 'deleted')
                  await tx.communityListItem.delete({ where: { id: item.id } });
                else
                  await tx.communityListItem.update({
                    where: { id: item.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 7. Rating
              for (const rat of snap.snapshots.ratings) {
                if (rat.action === 'deleted') {
                  const dupRat = await tx.rating.findUnique({
                    where: {
                      userId_animeId: {
                        userId: rat.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                  });
                  const canonRat = await tx.rating.findUnique({
                    where: {
                      userId_animeId: {
                        userId: rat.userId,
                        animeId: snap.canonicalId,
                      },
                    },
                  });
                  if (
                    dupRat &&
                    canonRat &&
                    dupRat.updatedAt > canonRat.updatedAt
                  ) {
                    await tx.rating.update({
                      where: {
                        userId_animeId: {
                          userId: rat.userId,
                          animeId: snap.canonicalId,
                        },
                      },
                      data: {
                        score: dupRat.score,
                        updatedAt: dupRat.updatedAt,
                      },
                    });
                  }
                  if (dupRat)
                    await tx.rating.delete({
                      where: {
                        userId_animeId: {
                          userId: rat.userId,
                          animeId: snap.duplicateId,
                        },
                      },
                    });
                } else {
                  await tx.rating.update({
                    where: {
                      userId_animeId: {
                        userId: rat.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                    data: { animeId: snap.canonicalId },
                  });
                }
              }
              // 8. UserAnimeList
              for (const ul of snap.snapshots.userAnimeLists) {
                if (ul.action === 'deleted') {
                  const dupUl = await tx.userAnimeList.findUnique({
                    where: {
                      userId_animeId: {
                        userId: ul.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                  });
                  const canonUl = await tx.userAnimeList.findUnique({
                    where: {
                      userId_animeId: {
                        userId: ul.userId,
                        animeId: snap.canonicalId,
                      },
                    },
                  });
                  if (dupUl && canonUl) {
                    const dupIsNewer = dupUl.updatedAt > canonUl.updatedAt;
                    await tx.userAnimeList.update({
                      where: {
                        userId_animeId: {
                          userId: ul.userId,
                          animeId: snap.canonicalId,
                        },
                      },
                      data: {
                        status: dupIsNewer ? dupUl.status : canonUl.status,
                        score: dupIsNewer ? dupUl.score : canonUl.score,
                        notes: dupIsNewer ? dupUl.notes : canonUl.notes,
                        episodesWatched: Math.max(
                          canonUl.episodesWatched,
                          dupUl.episodesWatched,
                        ),
                        rewatchCount: Math.max(
                          canonUl.rewatchCount,
                          dupUl.rewatchCount,
                        ),
                        private: dupIsNewer ? dupUl.private : canonUl.private,
                        startedAt:
                          canonUl.startedAt && dupUl.startedAt
                            ? canonUl.startedAt < dupUl.startedAt
                              ? canonUl.startedAt
                              : dupUl.startedAt
                            : (canonUl.startedAt ?? dupUl.startedAt),
                        completedAt:
                          canonUl.completedAt && dupUl.completedAt
                            ? canonUl.completedAt > dupUl.completedAt
                              ? canonUl.completedAt
                              : dupUl.completedAt
                            : (canonUl.completedAt ?? dupUl.completedAt),
                        updatedAt: dupIsNewer
                          ? dupUl.updatedAt
                          : canonUl.updatedAt,
                      },
                    });
                  }
                  if (dupUl)
                    await tx.userAnimeList.delete({
                      where: {
                        userId_animeId: {
                          userId: ul.userId,
                          animeId: snap.duplicateId,
                        },
                      },
                    });
                } else {
                  await tx.userAnimeList.update({
                    where: {
                      userId_animeId: {
                        userId: ul.userId,
                        animeId: snap.duplicateId,
                      },
                    },
                    data: { animeId: snap.canonicalId },
                  });
                }
              }
              // 9. AnimeSource
              for (const src of snap.snapshots.animeSources) {
                if (src.action === 'deleted')
                  await tx.animeSource.delete({ where: { id: src.id } });
                else
                  await tx.animeSource.update({
                    where: { id: src.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 10. AnimeExternalId
              for (const ext of snap.snapshots.animeExternalIds) {
                if (ext.action === 'deleted')
                  await tx.animeExternalId.delete({ where: { id: ext.id } });
                else
                  await tx.animeExternalId.update({
                    where: { id: ext.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 11. AnimeAlias
              for (const al of snap.snapshots.animeAliases) {
                if (al.action === 'deleted')
                  await tx.animeAlias.delete({ where: { id: al.id } });
                else
                  await tx.animeAlias.update({
                    where: { id: al.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 12. ReconciliationReview
              for (const rev of snap.snapshots.reconciliationReviews) {
                if (rev.action === 'deleted')
                  await tx.reconciliationReview.delete({
                    where: { id: rev.id },
                  });
                else
                  await tx.reconciliationReview.update({
                    where: { id: rev.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 13. Post
              if (snap.snapshots.posts.length > 0)
                await tx.post.updateMany({
                  where: { animeId: snap.duplicateId },
                  data: { animeId: snap.canonicalId },
                });
              // 14. GachaAnimeRelationCandidate
              if (snap.snapshots.gachaAnimeRelationCandidateSources.length > 0)
                await tx.gachaAnimeRelationCandidate.updateMany({
                  where: { sourceAnimeId: snap.duplicateId },
                  data: { sourceAnimeId: snap.canonicalId },
                });
              if (snap.snapshots.gachaAnimeRelationCandidateTargets.length > 0)
                await tx.gachaAnimeRelationCandidate.updateMany({
                  where: { targetAnimeId: snap.duplicateId },
                  data: { targetAnimeId: snap.canonicalId },
                });
              // 15. GachaSetAnime
              for (const gsa of snap.snapshots.gachaSetAnime) {
                if (gsa.action === 'deleted')
                  await tx.gachaSetAnime.delete({
                    where: { animeId: snap.duplicateId },
                  });
                else
                  await tx.gachaSetAnime.update({
                    where: { animeId: snap.duplicateId },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 16. CardAnimeAppearance
              for (const app of snap.snapshots.cardAnimeAppearances) {
                if (app.action === 'deleted')
                  await tx.cardAnimeAppearance.delete({
                    where: {
                      cardId_animeId: {
                        cardId: app.cardId,
                        animeId: snap.duplicateId,
                      },
                    },
                  });
                else
                  await tx.cardAnimeAppearance.update({
                    where: {
                      cardId_animeId: {
                        cardId: app.cardId,
                        animeId: snap.duplicateId,
                      },
                    },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 17. Card
              if (snap.snapshots.cards.length > 0)
                await tx.card.updateMany({
                  where: { animeId: snap.duplicateId },
                  data: { animeId: snap.canonicalId },
                });
              // 18. GachaSetWishlist
              for (const w of snap.snapshots.gachaSetWishlists) {
                if (w.action === 'deleted')
                  await tx.gachaSetWishlist.delete({ where: { id: w.id } });
                else
                  await tx.gachaSetWishlist.update({
                    where: { id: w.id },
                    data: { animeId: snap.canonicalId },
                  });
              }
              // 19. Genres
              if (snap.snapshots.genres.length > 0) {
                await tx.anime.update({
                  where: { id: snap.canonicalId },
                  data: {
                    genres: {
                      connect: snap.snapshots.genres.map((g) => ({ id: g.id })),
                    },
                  },
                });
                await tx.anime.update({
                  where: { id: snap.duplicateId },
                  data: { genres: { set: [] } },
                });
              }

              await tx.anime.update({
                where: { id: snap.duplicateId },
                data: { published: false },
              });
            }
          },
          { timeout: 60_000, maxWait: 10_000 },
        );
      } catch (err) {
        auditLog.appliedMerges.length = auditInsertIndex;
        persistAudit();
        throw err;
      }
    } catch (err) {
      if (err instanceof GroupConflictError) {
        auditLog.runtimeConflicts.push({
          groupKey: group.groupKey,
          duplicateId: group.duplicateIds.join(','),
          reason: err.message,
        });
        persistAudit();
        continue;
      }
      throw err;
    }
  }

  return auditLog;
}

/**
 * Reverte em ordem inversa os merges registrados no auditLog. Restaura as
 * linhas completas (fullRow) das relações movidas ou coalescidas, inclusive
 * Genre (ambos os lados) e UserAnimeList, e os campos completos dos Animes.
 */
export async function rollbackReconcile(
  prisma: PrismaClient,
  auditLog: ReconcileAuditLog,
): Promise<{ rolledBackMerges: number }> {
  const reversed = [...auditLog.appliedMerges].reverse();
  let rolledBackMerges = 0;

  const updateWithFullRow = async (
    model: { update: (args: never) => Promise<unknown> },
    where: Record<string, unknown>,
    fullRow: JsonRow | undefined,
    fallback: JsonRow,
    overrides: JsonRow,
  ) => {
    const exclude = new Set<string>();
    for (const [key, value] of Object.entries(where)) {
      exclude.add(key);
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const nestedKey of Object.keys(value)) exclude.add(nestedKey);
      }
    }
    const base = fullRow ? omitKeys(fullRow, [...exclude]) : fallback;
    await model.update({
      where,
      data: { ...base, ...overrides },
    } as never);
  };

  for (const snap of reversed) {
    await prisma.$transaction(async (tx) => {
      const s = snap.snapshots;

      // Genres: restaura exatamente os conjuntos antes do merge em ambos os lados.
      if (Array.isArray(s.genres)) {
        await tx.anime.update({
          where: { id: snap.duplicateId },
          data: {
            genres: { set: s.genres.map((g) => ({ id: g.id })) },
          },
        });
      }
      if (Array.isArray(s.genresCanonical)) {
        await tx.anime.update({
          where: { id: snap.canonicalId },
          data: {
            genres: { set: s.genresCanonical.map((g) => ({ id: g.id })) },
          },
        });
      }

      // GachaSetWishlist (moved/deleted)
      for (const w of s.gachaSetWishlists) {
        if (w.action === 'moved') {
          await updateWithFullRow(
            tx.gachaSetWishlist as never,
            { id: w.id },
            w.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (w.fullRow) {
          await tx.gachaSetWishlist.create({ data: w.fullRow as never });
        }
      }

      // Card
      for (const c of s.cards) {
        await updateWithFullRow(
          tx.card as never,
          { id: c.id },
          c.fullRow,
          { animeId: snap.duplicateId },
          { animeId: snap.duplicateId },
        );
      }

      // CardAnimeAppearance (moved/deleted)
      for (const app of s.cardAnimeAppearances) {
        if (app.action === 'moved') {
          await updateWithFullRow(
            tx.cardAnimeAppearance as never,
            {
              cardId_animeId: {
                cardId: app.cardId,
                animeId: snap.canonicalId,
              },
            },
            app.fullRow,
            { role: null, source: 'MAL', observedAt: new Date().toISOString() },
            { animeId: snap.duplicateId },
          );
        } else if (app.fullRow) {
          await tx.cardAnimeAppearance.create({ data: app.fullRow as never });
        }
      }

      // GachaSetAnime (moved/deleted)
      for (const gsa of s.gachaSetAnime) {
        if (gsa.action === 'moved') {
          await updateWithFullRow(
            tx.gachaSetAnime as never,
            { animeId: snap.canonicalId },
            gsa.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (gsa.fullRow) {
          await tx.gachaSetAnime.create({ data: gsa.fullRow as never });
        }
      }

      // GachaAnimeRelationCandidate
      for (const src of s.gachaAnimeRelationCandidateSources) {
        await updateWithFullRow(
          tx.gachaAnimeRelationCandidate as never,
          { id: src.id },
          src.fullRow,
          { sourceAnimeId: snap.duplicateId },
          { sourceAnimeId: snap.duplicateId },
        );
      }
      for (const tgt of s.gachaAnimeRelationCandidateTargets) {
        await updateWithFullRow(
          tx.gachaAnimeRelationCandidate as never,
          { id: tgt.id },
          tgt.fullRow,
          { targetAnimeId: snap.duplicateId },
          { targetAnimeId: snap.duplicateId },
        );
      }

      // Post
      for (const p of s.posts) {
        await updateWithFullRow(
          tx.post as never,
          { id: p.id },
          p.fullRow,
          { animeId: snap.duplicateId },
          { animeId: snap.duplicateId },
        );
      }

      // ReconciliationReview (moved/deleted)
      for (const r of s.reconciliationReviews) {
        if (r.action === 'moved') {
          await updateWithFullRow(
            tx.reconciliationReview as never,
            { id: r.id },
            r.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (r.fullRow) {
          await tx.reconciliationReview.create({ data: r.fullRow as never });
        }
      }

      // AnimeAlias (moved/deleted)
      for (const al of s.animeAliases) {
        if (al.action === 'moved') {
          await updateWithFullRow(
            tx.animeAlias as never,
            { id: al.id },
            al.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (al.fullRow) {
          await tx.animeAlias.create({ data: al.fullRow as never });
        }
      }

      // AnimeExternalId (moved/deleted)
      for (const ext of s.animeExternalIds) {
        if (ext.action === 'moved') {
          await updateWithFullRow(
            tx.animeExternalId as never,
            { id: ext.id },
            ext.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (ext.fullRow) {
          await tx.animeExternalId.create({ data: ext.fullRow as never });
        }
      }

      // AnimeSource (moved/deleted)
      for (const src of s.animeSources) {
        if (src.action === 'moved') {
          await updateWithFullRow(
            tx.animeSource as never,
            { id: src.id },
            src.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (src.fullRow) {
          await tx.animeSource.create({ data: src.fullRow as never });
        }
      }

      // UserAnimeList: restaura campos completos do canônico e recria o duplicado.
      for (const ul of s.userAnimeLists) {
        if (ul.action === 'moved') {
          await updateWithFullRow(
            tx.userAnimeList as never,
            {
              userId_animeId: {
                userId: ul.userId,
                animeId: snap.canonicalId,
              },
            },
            ul.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (ul.action === 'deleted') {
          if (ul.canonicalFullRow) {
            const canonData = omitKeys(ul.canonicalFullRow, [
              'userId',
              'animeId',
            ]);
            await tx.userAnimeList.update({
              where: {
                userId_animeId: {
                  userId: ul.userId,
                  animeId: snap.canonicalId,
                },
              },
              data: canonData as never,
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
                rewatchCount: ul.canonicalBefore.rewatchCount,
                private: ul.canonicalBefore.private,
                startedAt: ul.canonicalBefore.startedAt
                  ? new Date(ul.canonicalBefore.startedAt)
                  : null,
                completedAt: ul.canonicalBefore.completedAt
                  ? new Date(ul.canonicalBefore.completedAt)
                  : null,
                updatedAt: new Date(ul.canonicalBefore.updatedAt),
              },
            });
          }
          if (ul.fullRow) {
            await tx.userAnimeList.create({ data: ul.fullRow as never });
          }
        }
      }

      // Rating: restaura campos completos do canônico e recria o duplicado.
      for (const rat of s.ratings) {
        if (rat.action === 'moved') {
          await updateWithFullRow(
            tx.rating as never,
            {
              userId_animeId: {
                userId: rat.userId,
                animeId: snap.canonicalId,
              },
            },
            rat.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (rat.action === 'deleted') {
          if (rat.canonicalFullRow) {
            const canonData = omitKeys(rat.canonicalFullRow, [
              'userId',
              'animeId',
            ]);
            await tx.rating.update({
              where: {
                userId_animeId: {
                  userId: rat.userId,
                  animeId: snap.canonicalId,
                },
              },
              data: canonData as never,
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
          if (rat.fullRow) {
            await tx.rating.create({ data: rat.fullRow as never });
          }
        }
      }

      // CommunityListItem (moved/deleted)
      for (const item of s.communityListItems) {
        if (item.action === 'moved') {
          await updateWithFullRow(
            tx.communityListItem as never,
            { id: item.id },
            item.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (item.fullRow) {
          await tx.communityListItem.create({ data: item.fullRow as never });
        }
      }

      // Favorite (moved/deleted)
      for (const fav of s.favorites) {
        if (fav.action === 'moved') {
          await updateWithFullRow(
            tx.favorite as never,
            {
              userId_animeId: {
                userId: fav.userId,
                animeId: snap.canonicalId,
              },
            },
            fav.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (fav.fullRow) {
          await tx.favorite.create({ data: fav.fullRow as never });
        }
      }

      // AnimeSchedule (moved/deleted)
      for (const sched of s.animeSchedules) {
        if (sched.action === 'moved') {
          await updateWithFullRow(
            tx.animeSchedule as never,
            { id: sched.id },
            sched.fullRow,
            { animeId: snap.duplicateId },
            { animeId: snap.duplicateId },
          );
        } else if (sched.fullRow) {
          await tx.animeSchedule.create({ data: sched.fullRow as never });
        }
      }

      // EpisodeView
      for (const v of s.episodeViews) {
        await updateWithFullRow(
          tx.episodeView as never,
          { id: BigInt(v.id) },
          v.fullRow,
          { animeId: snap.duplicateId },
          { animeId: snap.duplicateId, id: BigInt(v.id) },
        );
      }

      // Comment
      for (const c of s.comments) {
        await updateWithFullRow(
          tx.comment as never,
          { id: c.id },
          c.fullRow,
          { animeId: snap.duplicateId },
          { animeId: snap.duplicateId },
        );
      }

      // Episode
      for (const ep of s.episodes) {
        await updateWithFullRow(
          tx.episode as never,
          { id: ep.id },
          ep.fullRow,
          { animeId: snap.duplicateId },
          { animeId: snap.duplicateId },
        );
      }

      // Restore canonical & duplicate Anime fields (full row when present)
      if (
        Object.keys(snap.canonicalUpdated).length > 0 ||
        snap.canonicalFullRow
      ) {
        if (snap.canonicalFullRow) {
          await tx.anime.update({
            where: { id: snap.canonicalId },
            data: omitKeys(snap.canonicalFullRow, ['id']) as never,
          });
        } else {
          await tx.anime.update({
            where: { id: snap.canonicalId },
            data: {
              anilistId: snap.canonicalBefore.anilistId,
              malId: snap.canonicalBefore.malId,
            },
          });
        }
      }
      if (snap.duplicateFullRow) {
        await tx.anime.update({
          where: { id: snap.duplicateId },
          data: omitKeys(snap.duplicateFullRow, ['id']) as never,
        });
      } else {
        await tx.anime.update({
          where: { id: snap.duplicateId },
          data: {
            published: snap.duplicateBefore.published,
            anilistId: snap.duplicateBefore.anilistId,
            malId: snap.duplicateBefore.malId,
          },
        });
      }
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

    const auditLog = await reconcileDuplicateAnimes(prisma, {
      apply,
      auditFile,
    });
    const serialized = JSON.stringify(auditLog, null, 2);
    if (auditFile) {
      writeAuditDurably(resolve(auditFile), serialized);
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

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

          // --- Policy B: coalesce das 8 relações com restrição única (com snapshot de auditoria) ---
          const auditSnapshots: Record<string, unknown[]> = {};

          // 1. Favorite (@@id([userId, animeId]))
          const dupFavs = await tx.favorite.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.favorite = dupFavs;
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
              await tx.favorite.delete({
                where: {
                  userId_animeId: { userId: fav.userId, animeId: dupId },
                },
              });
            } else {
              await tx.favorite.update({
                where: {
                  userId_animeId: { userId: fav.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 2. CommunityListItem (listId_animeId)
          const dupListItems = await tx.communityListItem.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.communityListItem = dupListItems;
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
              await tx.communityListItem.delete({ where: { id: item.id } });
            } else {
              await tx.communityListItem.update({
                where: { id: item.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 3. Rating (@@id([userId, animeId])): mantém updatedAt mais recente
          const dupRatings = await tx.rating.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.rating = dupRatings;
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
              await tx.rating.update({
                where: {
                  userId_animeId: { userId: rat.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 4. UserAnimeList (@@id([userId, animeId])): status/score/notes mais recentes + max(episodesWatched)
          const dupUserLists = await tx.userAnimeList.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.userAnimeList = dupUserLists;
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
              await tx.userAnimeList.update({
                where: {
                  userId_animeId: { userId: ul.userId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 5. AnimeSource (animeId_sourceId): coalescer exato, abortar em externalKey conflitante
          const dupSources = await tx.animeSource.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.animeSource = dupSources;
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
                throw new Error(
                  `Conflito de AnimeSource (${src.sourceId}: ${canonSrc.externalKey} vs ${src.externalKey}); abortando grupo ${group.groupKey}.`,
                );
              }
              await tx.animeSource.delete({ where: { id: src.id } });
            } else {
              await tx.animeSource.update({
                where: { id: src.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 6. AnimeExternalId: preserva chaves distintas, coalescer exatas
          const dupExtIds = await tx.animeExternalId.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.animeExternalId = dupExtIds;
          for (const ext of dupExtIds) {
            await tx.animeExternalId.update({
              where: { id: ext.id },
              data: { animeId: group.canonicalId! },
            });
          }

          // 7. AnimeAlias (animeId_locale_title): coalescer exatos
          const dupAliases = await tx.animeAlias.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.animeAlias = dupAliases;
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
              await tx.animeAlias.delete({ where: { id: al.id } });
            } else {
              await tx.animeAlias.update({
                where: { id: al.id },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 8. ReconciliationReview: coalescer PENDING duplicado no mesmo (provider, scopeKey)
          const dupReviews = await tx.reconciliationReview.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.reconciliationReview = dupReviews;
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
                await tx.reconciliationReview.delete({ where: { id: rev.id } });
                continue;
              }
            }
            await tx.reconciliationReview.update({
              where: { id: rev.id },
              data: { animeId: group.canonicalId! },
            });
          }

          // 9. Post.animeId
          const dupPosts = await tx.post.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.post = dupPosts;
          if (dupPosts.length > 0) {
            await tx.post.updateMany({
              where: { animeId: dupId },
              data: { animeId: group.canonicalId! },
            });
          }

          // 10. GachaAnimeRelationCandidate (sourceAnimeId / targetAnimeId)
          const dupGachaSources = await tx.gachaAnimeRelationCandidate.findMany(
            { where: { sourceAnimeId: dupId } },
          );
          const dupGachaTargets = await tx.gachaAnimeRelationCandidate.findMany(
            { where: { targetAnimeId: dupId } },
          );
          auditSnapshots.gachaAnimeRelationCandidateSource = dupGachaSources;
          auditSnapshots.gachaAnimeRelationCandidateTarget = dupGachaTargets;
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

          // 11. GachaSetAnime (@id animeId): coalescer se mesmo gachaSetId, abortar se conflitante
          const dupSetAnime = await tx.gachaSetAnime.findUnique({
            where: { animeId: dupId },
          });
          auditSnapshots.gachaSetAnime = dupSetAnime ? [dupSetAnime] : [];
          if (dupSetAnime) {
            const canonSetAnime = await tx.gachaSetAnime.findUnique({
              where: { animeId: group.canonicalId! },
            });
            if (canonSetAnime) {
              if (canonSetAnime.gachaSetId !== dupSetAnime.gachaSetId) {
                throw new Error(
                  `Conflito de GachaSetAnime (${canonSetAnime.gachaSetId} vs ${dupSetAnime.gachaSetId}); abortando grupo ${group.groupKey}.`,
                );
              }
              await tx.gachaSetAnime.delete({ where: { animeId: dupId } });
            } else {
              await tx.gachaSetAnime.update({
                where: { animeId: dupId },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 12. CardAnimeAppearance (@@id([cardId, animeId])): coalescer exatas
          const dupCardApps = await tx.cardAnimeAppearance.findMany({
            where: { animeId: dupId },
          });
          auditSnapshots.cardAnimeAppearance = dupCardApps;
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
              await tx.cardAnimeAppearance.delete({
                where: {
                  cardId_animeId: { cardId: app.cardId, animeId: dupId },
                },
              });
            } else {
              await tx.cardAnimeAppearance.update({
                where: {
                  cardId_animeId: { cardId: app.cardId, animeId: dupId },
                },
                data: { animeId: group.canonicalId! },
              });
            }
          }

          // 13. Genre (M2M implícito): conectar ao canônico e desconectar do duplicado
          const dupWithGenres = await tx.anime.findUnique({
            where: { id: dupId },
            select: { genres: { select: { id: true } } },
          });
          auditSnapshots.genres = dupWithGenres?.genres ?? [];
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

          console.log(
            JSON.stringify({
              auditRollbackSnapshot: {
                groupKey: group.groupKey,
                canonicalId: group.canonicalId,
                duplicateId: dupId,
                snapshots: auditSnapshots,
              },
            }),
          );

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

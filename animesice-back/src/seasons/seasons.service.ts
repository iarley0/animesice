import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SeasonStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import {
  XP_ACTION_RULES,
  XP_CATEGORY_DAILY_CAPS,
  XP_TIERS,
  getNextQuarterCode,
  getQuarterBounds,
  getQuarterCode,
  getSeasonLevel,
  getSeasonTier,
  getTierCosmetics,
  getUtcDayBounds,
  isEligibleXpAction,
  type SeasonTier,
} from '@/seasons/xp-rules';

export interface AwardXpInput {
  userId: string;
  action: string;
  source: string;
  metadata?: Prisma.InputJsonValue;
  now?: Date;
}

export interface AwardXpResult {
  awarded: boolean;
  reason?:
    | 'INELIGIBLE_ACTION'
    | 'INVALID_SOURCE'
    | 'NO_ACTIVE_SEASON'
    | 'DUPLICATE_SOURCE'
    | 'ACTION_DAILY_CAP_REACHED'
    | 'CATEGORY_DAILY_CAP_REACHED';
  points: number;
  ledgerId?: string;
  seasonId?: string;
  seasonCode?: string;
  progress?: {
    xp: number;
    level: number;
    tier: SeasonTier;
    actionsCount: number;
  };
}

export interface CloseSeasonInput {
  seasonCode?: string;
  closedById?: string;
  nextSeasonCode?: string;
  nextSeasonName?: string;
  nextSeasonTheme?: string;
  now?: Date;
}

@Injectable()
export class SeasonsService {
  constructor(private readonly prisma: PrismaService) {}

  getPublicRules() {
    return {
      actions: Object.values(XP_ACTION_RULES),
      categoryDailyCaps: XP_CATEGORY_DAILY_CAPS,
      tiers: XP_TIERS,
      levelFormula: '1 + floor(xp / 100)',
      antiCheat: {
        ledgerImmutable: true,
        dedupeBy: ['userId', 'action', 'source'],
        dailyResetTimezone: 'UTC',
      },
    };
  }

  async getActiveSeasonHighlight(userId?: string) {
    const season = await this.prisma.season.findFirst({
      where: { status: SeasonStatus.ACTIVE },
      orderBy: { startsAt: 'desc' },
    });

    if (!season) {
      return { season: null, progress: null };
    }

    let progress = null;
    if (userId) {
      const row = await this.prisma.userSeasonProgress.findUnique({
        where: {
          seasonId_userId: {
            seasonId: season.id,
            userId,
          },
        },
      });
      progress = row
        ? {
            xp: row.xp,
            level: row.level,
            tier: row.tier,
            rankPosition: row.rankPosition,
            actionsCount: row.actionsCount,
            updatedAt: row.updatedAt,
          }
        : {
            xp: 0,
            level: 1,
            tier: 'Cristal',
            rankPosition: null,
            actionsCount: 0,
            updatedAt: null,
          };
    }

    return {
      season: {
        id: season.id,
        code: season.code,
        name: season.name,
        theme: season.theme,
        status: season.status,
        startsAt: season.startsAt,
        endsAt: season.endsAt,
      },
      progress,
    };
  }

  async getUserLegacyHistory(userId: string, requesterId?: string) {
    if (requesterId !== userId) {
      const privacy = await this.prisma.privacySettings.findUnique({
        where: { userId },
        select: { profilePublic: true },
      });
      if (privacy && privacy.profilePublic === false) {
        throw new NotFoundException('Perfil privado.');
      }
    }

    const [badges, snapshots] = await Promise.all([
      this.prisma.userLegacyBadge.findMany({
        where: { userId },
        include: {
          season: {
            select: {
              id: true,
              code: true,
              name: true,
              theme: true,
              startsAt: true,
              endsAt: true,
              closedAt: true,
            },
          },
        },
        orderBy: { awardedAt: 'desc' },
      }),
      this.prisma.userSeasonProgress.findMany({
        where: {
          userId,
          season: { status: SeasonStatus.CLOSED },
        },
        include: {
          season: {
            select: {
              id: true,
              code: true,
              name: true,
              theme: true,
              startsAt: true,
              endsAt: true,
              closedAt: true,
            },
          },
        },
        orderBy: { season: { startsAt: 'desc' } },
      }),
    ]);

    return {
      userId,
      badges,
      seasons: snapshots,
    };
  }

  async awardXp(input: AwardXpInput): Promise<AwardXpResult> {
    if (!isEligibleXpAction(input.action)) {
      return { awarded: false, reason: 'INELIGIBLE_ACTION', points: 0 };
    }
    const normalizedSource = input.source.trim();
    if (!normalizedSource) {
      return { awarded: false, reason: 'INVALID_SOURCE', points: 0 };
    }

    const rule = XP_ACTION_RULES[input.action];
    const now = input.now ?? new Date();
    const { startOfDay, endOfDay } = getUtcDayBounds(now);

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Serialize concurrent XP awards for the same user before cap checks
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.userId}), hashtext('xp_ledger'))`;

        const season = await tx.season.findFirst({
          where: { status: SeasonStatus.ACTIVE },
          orderBy: { startsAt: 'desc' },
        });
        if (!season) {
          return { awarded: false, reason: 'NO_ACTIVE_SEASON', points: 0 };
        }

        const existing = await tx.xpLedger.findUnique({
          where: {
            userId_action_source: {
              userId: input.userId,
              action: rule.action,
              source: normalizedSource,
            },
          },
          select: { id: true },
        });
        if (existing) {
          return {
            awarded: false,
            reason: 'DUPLICATE_SOURCE',
            points: 0,
            seasonId: season.id,
            seasonCode: season.code,
          };
        }

        const actionCountToday = await tx.xpLedger.count({
          where: {
            userId: input.userId,
            action: rule.action,
            createdAt: { gte: startOfDay, lt: endOfDay },
          },
        });
        if (actionCountToday >= rule.dailyActionCap) {
          return {
            awarded: false,
            reason: 'ACTION_DAILY_CAP_REACHED',
            points: 0,
            seasonId: season.id,
            seasonCode: season.code,
          };
        }

        const categoryAgg = await tx.xpLedger.aggregate({
          where: {
            userId: input.userId,
            category: rule.category,
            createdAt: { gte: startOfDay, lt: endOfDay },
          },
          _sum: { points: true },
        });
        const categoryPointsToday = categoryAgg._sum.points ?? 0;
        const categoryCap = XP_CATEGORY_DAILY_CAPS[rule.category];
        if (categoryPointsToday + rule.points > categoryCap) {
          return {
            awarded: false,
            reason: 'CATEGORY_DAILY_CAP_REACHED',
            points: 0,
            seasonId: season.id,
            seasonCode: season.code,
          };
        }

        const ledger = await tx.xpLedger.create({
          data: {
            seasonId: season.id,
            userId: input.userId,
            action: rule.action,
            category: rule.category,
            source: normalizedSource,
            points: rule.points,
            metadata: input.metadata,
            createdAt: now,
          },
        });

        const seasonTotals = await tx.xpLedger.aggregate({
          where: {
            seasonId: season.id,
            userId: input.userId,
          },
          _sum: { points: true },
          _count: { _all: true },
        });
        const nextXp = seasonTotals._sum.points ?? rule.points;
        const nextLevel = getSeasonLevel(nextXp);
        const nextTier = getSeasonTier(nextXp);
        const nextActionsCount = seasonTotals._count._all;

        await tx.userSeasonProgress.upsert({
          where: {
            seasonId_userId: {
              seasonId: season.id,
              userId: input.userId,
            },
          },
          create: {
            seasonId: season.id,
            userId: input.userId,
            xp: nextXp,
            level: nextLevel,
            tier: nextTier,
            actionsCount: nextActionsCount,
          },
          update: {
            xp: nextXp,
            level: nextLevel,
            tier: nextTier,
            actionsCount: nextActionsCount,
          },
        });

        return {
          awarded: true,
          points: rule.points,
          ledgerId: ledger.id,
          seasonId: season.id,
          seasonCode: season.code,
          progress: {
            xp: nextXp,
            level: nextLevel,
            tier: nextTier,
            actionsCount: nextActionsCount,
          },
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return { awarded: false, reason: 'DUPLICATE_SOURCE', points: 0 };
      }
      throw error;
    }
  }

  async closeActiveSeason(input: CloseSeasonInput = {}) {
    const now = input.now ?? new Date();

    return this.prisma.$transaction(async (tx) => {
      const target = input.seasonCode
        ? await tx.season.findUnique({ where: { code: input.seasonCode } })
        : await tx.season.findFirst({
            where: { status: SeasonStatus.ACTIVE },
            orderBy: { startsAt: 'desc' },
          });

      if (!target) {
        throw new BadRequestException('Nenhuma temporada encontrada.');
      }

      if (target.status === SeasonStatus.CLOSED) {
        const nextSeason = await tx.season.findFirst({
          where: { status: SeasonStatus.ACTIVE },
          orderBy: { startsAt: 'desc' },
        });
        return {
          alreadyClosed: true,
          season: target,
          snapshotsUpdated: 0,
          badgesAwarded: 0,
          nextSeason,
        };
      }

      const claim = await tx.season.updateMany({
        where: { id: target.id, status: SeasonStatus.ACTIVE },
        data: {
          status: SeasonStatus.CLOSED,
          closedAt: now,
          closedById: input.closedById ?? null,
        },
      });
      if (claim.count === 0) {
        const alreadyClosedSeason = await tx.season.findUnique({
          where: { id: target.id },
        });
        const nextSeason = await tx.season.findFirst({
          where: { status: SeasonStatus.ACTIVE },
          orderBy: { startsAt: 'desc' },
        });
        return {
          alreadyClosed: true,
          season: alreadyClosedSeason ?? target,
          snapshotsUpdated: 0,
          badgesAwarded: 0,
          nextSeason,
        };
      }
      const closedSeason = await tx.season.findUniqueOrThrow({
        where: { id: target.id },
      });

      const standings = await tx.userSeasonProgress.findMany({
        where: { seasonId: target.id },
        orderBy: [{ xp: 'desc' }, { userId: 'asc' }],
      });

      let badgesAwarded = 0;
      for (let i = 0; i < standings.length; i += 1) {
        const row = standings[i];
        if (!row) continue;
        const rankPosition = i + 1;
        const tier = getSeasonTier(row.xp);
        const cosmetics = getTierCosmetics(tier);

        await tx.userSeasonProgress.update({
          where: {
            seasonId_userId: {
              seasonId: target.id,
              userId: row.userId,
            },
          },
          data: { rankPosition, tier },
        });

        const badgeCode = `season:${target.code}:${tier.toLowerCase()}`;
        const badgeName = `${tier} — ${target.name}`;

        const created = await tx.userLegacyBadge.upsert({
          where: {
            seasonId_userId_badgeCode: {
              seasonId: target.id,
              userId: row.userId,
              badgeCode,
            },
          },
          create: {
            seasonId: target.id,
            userId: row.userId,
            badgeCode,
            badgeName,
            tier,
            rankPosition,
            xpEarned: row.xp,
            cosmeticStyle: cosmetics.cosmeticStyle,
            cosmeticFrame: cosmetics.cosmeticFrame,
            awardedAt: now,
          },
          update: {
            rankPosition,
            xpEarned: row.xp,
          },
        });
        if (created) badgesAwarded += 1;
      }

      const nextCode =
        input.nextSeasonCode ??
        getNextQuarterCode(
          /^20\d\d-T[1-4]$/.test(target.code)
            ? target.code
            : getQuarterCode(now),
        );
      const existingNext = await tx.season.findUnique({
        where: { code: nextCode },
      });
      const bounds = /^20\d\d-T[1-4]$/.test(nextCode)
        ? getQuarterBounds(nextCode)
        : {
            startsAt: now,
            endsAt: new Date(now.getTime() + 90 * 86_400_000),
          };
      const nextSeason =
        existingNext ??
        (await tx.season.create({
          data: {
            code: nextCode,
            name: input.nextSeasonName ?? `Temporada ${nextCode}`,
            theme: input.nextSeasonTheme ?? 'Nova Era',
            status: SeasonStatus.ACTIVE,
            startsAt: bounds.startsAt,
            endsAt: bounds.endsAt,
          },
        }));

      return {
        alreadyClosed: false,
        season: closedSeason,
        snapshotsUpdated: standings.length,
        badgesAwarded,
        nextSeason,
      };
    });
  }
}

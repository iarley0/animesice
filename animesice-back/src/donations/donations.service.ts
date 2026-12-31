import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { LivePixService } from '@/billing/livepix.service';
import { computeVipEntitlement } from '@/vip/vip.entitlement';
import { VipService } from '@/vip/vip.service';
import {
  CreateDonationCheckoutDto,
  ListAdminDonationsQueryDto,
  ModerateDonationDto,
  UpdateDonationConfigDto,
} from './dto/donations.dto';
import {
  dayKey,
  formatTimeLabel,
  startOfSaoPauloDay,
  startOfSaoPauloPeriod,
} from './donations.time';
import { sanitizeDonationMessage } from './donations.validation';
const DEFAULTS = {
  modalEnabled: true,
  minAmountCents: 500,
  maxAmountCents: 50000,
  suggestedAmountsCents: [500, 1000, 2000, 5000],
  featuredAmountCents: 2000,
  vipDays: 4,
  modalDelayMs: 12000,
  modalCloseSeconds: 0,
  snoozeMinutes: 10080,
  snoozeDailyLimit: 100,
};
type Config = typeof DEFAULTS;
@Injectable()
export class DonationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly livepix: LivePixService,
    private readonly configService: ConfigService,
    @Optional() private readonly vipService?: VipService,
  ) {}
  private async runSerializableWithRetry<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(fn, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (
          !(
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2034'
          ) ||
          attempt === 2
        ) {
          throw error;
        }
        await new Promise((resolve) =>
          setTimeout(resolve, (20 + Math.random() * 30) * 2 ** attempt),
        );
      }
    }
    throw new Error('Serializable transaction retry exhausted.');
  }
  async config(): Promise<Config> {
    const row = await this.prisma.siteSetting.findUnique({
      where: { key: 'donations.config' },
    });
    try {
      return {
        ...DEFAULTS,
        ...(row?.value ? (JSON.parse(row.value) as Partial<Config>) : {}),
      };
    } catch {
      return DEFAULTS;
    }
  }
  async getPublicConfig() {
    return {
      ...(await this.config()),
      livePixAvailable: this.livepix.isConfigured(),
    };
  }
  async createCheckout(userId: string, dto: CreateDonationCheckoutDto) {
    if (!this.livepix.isConfigured()) throw new ServiceUnavailableException();
    const cfg = await this.config();
    if (
      !Number.isSafeInteger(dto.amountCents) ||
      dto.amountCents < cfg.minAmountCents ||
      dto.amountCents > cfg.maxAmountCents
    )
      throw new BadRequestException('Valor fora dos limites.');
    const message = sanitizeDonationMessage(dto.message);
    const prior = await this.prisma.donation.findUnique({
      where: {
        userId_idempotencyKey: { userId, idempotencyKey: dto.idempotencyKey },
      },
    });
    if (prior) {
      if (
        prior.amountCents !== dto.amountCents ||
        prior.message !== message ||
        prior.anonymous !== Boolean(dto.anonymous)
      )
        throw new ConflictException('Chave de idempotência já utilizada.');
      if (prior.status === 'PENDING' && !prior.checkoutUrl) {
        throw new ConflictException(
          'Checkout ainda está sendo criado. Tente novamente.',
        );
      }
      return this.checkoutDto(prior);
    }
    let donation;
    try {
      donation = await this.prisma.donation.create({
        data: {
          userId,
          amountCents: dto.amountCents,
          message,
          anonymous: Boolean(dto.anonymous),
          idempotencyKey: dto.idempotencyKey,
          vipDays: cfg.vipDays,
          expiresAt: new Date(Date.now() + 1800000),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const concurrent = await this.prisma.donation.findUnique({
          where: {
            userId_idempotencyKey: {
              userId,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });
        if (concurrent) {
          if (
            concurrent.amountCents !== dto.amountCents ||
            concurrent.message !== message ||
            concurrent.anonymous !== Boolean(dto.anonymous)
          ) {
            throw new ConflictException('Chave de idempotência já utilizada.');
          }
          if (concurrent.status === 'PENDING' && !concurrent.checkoutUrl) {
            throw new ConflictException(
              'Checkout ainda está sendo criado. Tente novamente.',
            );
          }
          return this.checkoutDto(concurrent);
        }
      }
      throw error;
    }
    try {
      const frontend =
        this.configService.get<string>('FRONTEND_URL') ??
        'https://animesice.com';
      const payment = await this.livepix.createPaymentCharge(
        dto.amountCents,
        `${frontend}/doacoes?tx=${donation.id}`,
      );
      return this.checkoutDto(
        await this.prisma.donation.update({
          where: { id: donation.id },
          data: payment,
        }),
      );
    } catch (error) {
      await this.prisma.donation.update({
        where: { id: donation.id },
        data: { status: 'EXPIRED' },
      });
      throw error;
    }
  }
  private checkoutDto(d: {
    id: string;
    status: string;
    amountCents: number;
    message: string | null;
    anonymous: boolean;
    vipDays: number;
    checkoutUrl: string | null;
    expiresAt: Date | null;
    confirmedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: d.id,
      status: d.status,
      amountCents: d.amountCents,
      message: d.message,
      anonymous: d.anonymous,
      vipDays: d.vipDays,
      checkoutUrl: d.checkoutUrl,
      expiresAt: d.expiresAt,
      confirmedAt: d.confirmedAt,
      createdAt: d.createdAt,
    };
  }
  async settleDonation(id: string) {
    return this.runSerializableWithRetry(async (tx) => {
      const result = await tx.donation.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'PAID', confirmedAt: new Date() },
      });
      if (!result.count) return;
      const donation = await tx.donation.findUniqueOrThrow({
        where: { id },
      });
      const user = await tx.user.findUniqueOrThrow({
        where: { id: donation.userId },
        select: { supporterVipUntil: true },
      });
      const now = new Date();
      const base =
        user.supporterVipUntil && user.supporterVipUntil > now
          ? user.supporterVipUntil
          : now;
      await tx.user.update({
        where: { id: donation.userId },
        data: {
          supporterVipUntil: new Date(
            base.getTime() + donation.vipDays * 86400000,
          ),
        },
      });
    });
  }
  async getTransactionStatus(userId: string, id: string) {
    const d = await this.prisma.donation.findFirst({ where: { id, userId } });
    if (!d) throw new NotFoundException();
    if (
      d.status === 'PENDING' &&
      d.reference &&
      (await this.livepix.isPaid(d.reference, d.amountCents))
    )
      await this.settleDonation(id);
    else if (d.status === 'PENDING' && d.expiresAt && d.expiresAt < new Date())
      await this.prisma.donation.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
    const fresh = await this.prisma.donation.findUniqueOrThrow({
      where: { id },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { supporterVipUntil: true },
    });
    return {
      id,
      status: fresh.status,
      amountCents: fresh.amountCents,
      message: fresh.message,
      anonymous: fresh.anonymous,
      vipDays: fresh.vipDays,
      checkoutUrl: fresh.checkoutUrl,
      expiresAt: fresh.expiresAt,
      confirmedAt: fresh.confirmedAt,
      createdAt: fresh.createdAt,
      supporterVipUntil: user?.supporterVipUntil,
    };
  }
  async handleWebhook(
    secret: string | undefined,
    body: {
      reference?: string;
      event?: string;
      resource?: { reference?: string };
    },
  ) {
    const expected =
      this.configService.get<string>('LIVEPIX_WEBHOOK_SECRET') ?? '';
    const a = Buffer.from(secret ?? '');
    const b = Buffer.from(expected);
    if (!expected || a.length !== b.length || !timingSafeEqual(a, b))
      throw new ForbiddenException();
    const reference = body.reference ?? body.resource?.reference;
    if (!reference) return { ok: true };
    const d = await this.prisma.donation.findUnique({
      where: { reference },
    });
    if (!d) {
      await this.vipService?.handleVerifiedWebhookEvent(body);
      return { ok: true };
    }
    if (body.event === 'payment.reversed') {
      await this.runSerializableWithRetry(async (tx) => {
        if (d.status === 'PENDING') {
          const cancelled = await tx.donation.updateMany({
            where: { id: d.id, status: 'PENDING' },
            data: { status: 'REVERSED', reversedAt: new Date() },
          });
          if (cancelled.count) return;
        }
        const changed = await tx.donation.updateMany({
          where: { id: d.id, status: 'PAID' },
          data: { status: 'REVERSED', reversedAt: new Date() },
        });
        if (changed.count !== 1) return;
        const user = await tx.user.findUniqueOrThrow({
          where: { id: d.userId },
          select: { supporterVipUntil: true },
        });
        if (user.supporterVipUntil) {
          const until = new Date(
            user.supporterVipUntil.getTime() - d.vipDays * 86400000,
          );
          await tx.user.update({
            where: { id: d.userId },
            data: { supporterVipUntil: until > new Date() ? until : null },
          });
        }
      });
    } else if (
      d.status === 'PENDING' &&
      (await this.livepix.isPaid(d.reference!, d.amountCents))
    )
      await this.settleDonation(d.id);
    return { ok: true };
  }
  async applySnooze(subjectKey: string) {
    const cfg = await this.config();
    const key = dayKey();
    const where = { subjectKey_dayKey: { subjectKey, dayKey: key } };
    return this.runSerializableWithRetry(async (tx) => {
      const current = await tx.donationSnooze.findUnique({ where });
      const count = current?.count ?? 0;
      if (count >= cfg.snoozeDailyLimit) {
        return {
          applied: false,
          snooze: this.snoozeState(current, cfg.snoozeDailyLimit, key),
        };
      }
      const snooze = await tx.donationSnooze.upsert({
        where,
        create: {
          subjectKey,
          dayKey: key,
          count: 1,
          snoozedUntil: new Date(Date.now() + cfg.snoozeMinutes * 60000),
        },
        update: {
          count: { increment: 1 },
          snoozedUntil: new Date(Date.now() + cfg.snoozeMinutes * 60000),
        },
      });
      return {
        applied: true,
        snooze: this.snoozeState(snooze, cfg.snoozeDailyLimit, key),
      };
    });
  }
  private snoozeState(
    row: { count: number; snoozedUntil: Date | null } | null,
    limit: number,
    key: string,
    now = new Date(),
  ) {
    const count = row?.count ?? 0;
    const until = row?.snoozedUntil ?? null;
    return {
      count,
      limit,
      remaining: Math.max(0, limit - count),
      snoozedUntil: until?.toISOString() ?? null,
      isSnoozed: Boolean(until && until.getTime() > now.getTime()),
      dayKey: key,
    };
  }
  private async buildLeaderboard(since: Date, limit: number, now: Date) {
    type AggregateRow = {
      userId: string;
      isPrivate: boolean;
      totalAmountCents: bigint | number;
      donationCount: bigint | number;
      latestConfirmedAt: Date;
      latestMessage: string | null;
    };
    const aggregates = await this.prisma.$queryRaw<AggregateRow[]>(Prisma.sql`
      WITH leaderboard AS (
        SELECT d."userId",
               (d."anonymous" OR d."nameHidden") AS "isPrivate",
               SUM(d."amountCents") AS "totalAmountCents",
               COUNT(*) AS "donationCount",
               MAX(d."confirmedAt") AS "latestConfirmedAt"
        FROM "Donation" d
        WHERE d."status" = 'PAID' AND d."confirmedAt" >= ${since}
        GROUP BY d."userId", (d."anonymous" OR d."nameHidden")
      )
      SELECT leaderboard."userId",
             leaderboard."isPrivate",
             leaderboard."totalAmountCents",
             leaderboard."donationCount",
             leaderboard."latestConfirmedAt",
             (
               SELECT m."message" FROM "Donation" m
               WHERE m."status" = 'PAID'
                 AND m."confirmedAt" >= ${since}
                 AND m."userId" = leaderboard."userId"
                 AND (m."anonymous" OR m."nameHidden") = leaderboard."isPrivate"
                 AND NOT m."messageHidden"
                 AND NULLIF(BTRIM(m."message"), '') IS NOT NULL
               ORDER BY m."confirmedAt" DESC
               LIMIT 1
             ) AS "latestMessage"
      FROM leaderboard
      ORDER BY leaderboard."totalAmountCents" DESC, leaderboard."latestConfirmedAt" DESC
      LIMIT ${limit}
    `);
    if (aggregates.length === 0) return [];
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(aggregates.map((row) => row.userId))] } },
      select: {
        id: true,
        name: true,
        userName: true,
        avatar: true,
        supporterVipUntil: true,
      },
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    return aggregates.map((row, index) => {
      const user = byId.get(row.userId);
      const isPublic = !row.isPrivate;
      const displayName = isPublic
        ? (user?.userName || user?.name || 'Apoiador').trim() || 'Apoiador'
        : 'Anônimo';
      return {
        rank: index + 1,
        displayName,
        userName: isPublic ? (user?.userName ?? null) : null,
        avatar: isPublic ? (user?.avatar ?? null) : null,
        initial: isPublic ? (displayName[0]?.toUpperCase() ?? 'A') : 'A',
        isVip:
          isPublic &&
          Boolean(user?.supporterVipUntil && user.supporterVipUntil > now),
        donationCount: Number(row.donationCount),
        totalAmountCents: Number(row.totalAmountCents),
        latestMessage: row.latestMessage,
        latestConfirmedAt: row.latestConfirmedAt.toISOString(),
      };
    });
  }
  async getModalData(userId?: string, subjectKey?: string) {
    const config = await this.getPublicConfig();
    const now = new Date();
    const user = userId
      ? await this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            role: true,
            vipTier: true,
            vipExpiresAt: true,
            vipAccumulatedDays: true,
            supporterVipUntil: true,
          },
        })
      : null;
    const paid = await this.prisma.donation.findMany({
      where: { status: 'PAID' },
      orderBy: { confirmedAt: 'desc' },
      take: 30,
      include: {
        user: {
          select: {
            name: true,
            userName: true,
            avatar: true,
            supporterVipUntil: true,
          },
        },
      },
    });
    const pub = (d: (typeof paid)[number]) => ({
      id: d.id,
      amountCents: d.amountCents,
      confirmedAt: (d.confirmedAt ?? d.createdAt).toISOString(),
      timeLabel: formatTimeLabel(d.confirmedAt ?? d.createdAt),
      displayName:
        d.anonymous || d.nameHidden
          ? 'Anônimo'
          : (d.user.userName || d.user.name || 'Apoiador').trim() || 'Apoiador',
      userName: d.anonymous || d.nameHidden ? null : d.user.userName,
      avatar: d.anonymous || d.nameHidden ? null : d.user.avatar,
      initial:
        d.anonymous || d.nameHidden
          ? 'A'
          : (d.user.name?.[0] ?? '?').toUpperCase(),
      isVip:
        !(d.anonymous || d.nameHidden) &&
        Boolean(d.user.supporterVipUntil && d.user.supporterVipUntil > now),
      message: d.messageHidden ? null : (d.message ?? null),
    });
    const snoozeRow = subjectKey
      ? await this.prisma.donationSnooze.findUnique({
          where: { subjectKey_dayKey: { subjectKey, dayKey: dayKey() } },
        })
      : null;
    const snooze = this.snoozeState(
      snoozeRow,
      config.snoozeDailyLimit,
      dayKey(),
      now,
    );
    return {
      config,
      isVip: computeVipEntitlement(user).hasAdFree,
      supporterVipUntil: user?.supporterVipUntil ?? null,
      snooze,
      topDay: await this.buildLeaderboard(startOfSaoPauloDay(now), 3, now),
      topMonth: await this.buildLeaderboard(
        startOfSaoPauloPeriod(now, 'month'),
        3,
        now,
      ),
      latest: paid.slice(0, 5).map(pub),
    };
  }
  async getOverview(userId?: string) {
    const now = new Date();
    const [config, user, donations, week, month, year] = await Promise.all([
      this.getPublicConfig(),
      userId
        ? this.prisma.user.findUnique({
            where: { id: userId },
            select: { supporterVipUntil: true },
          })
        : Promise.resolve(null),
      this.prisma.donation.findMany({
        where: { status: 'PAID' },
        orderBy: { confirmedAt: 'desc' },
        take: 15,
        include: {
          user: {
            select: {
              name: true,
              userName: true,
              avatar: true,
              supporterVipUntil: true,
            },
          },
        },
      }),
      this.buildLeaderboard(startOfSaoPauloPeriod(now, 'week'), 10, now),
      this.buildLeaderboard(startOfSaoPauloPeriod(now, 'month'), 10, now),
      this.buildLeaderboard(startOfSaoPauloPeriod(now, 'year'), 10, now),
    ]);
    const latest = donations.map((d) => {
      const ts = d.confirmedAt ?? d.createdAt;
      const isPublic = !d.anonymous && !d.nameHidden;
      const displayName = isPublic
        ? (d.user.userName || d.user.name || 'Apoiador').trim() || 'Apoiador'
        : 'Anônimo';
      return {
        id: d.id,
        displayName,
        userName: isPublic ? d.user.userName : null,
        avatar: isPublic ? d.user.avatar : null,
        initial: isPublic ? (displayName[0]?.toUpperCase() ?? 'A') : 'A',
        isVip:
          isPublic &&
          Boolean(d.user.supporterVipUntil && d.user.supporterVipUntil > now),
        amountCents: d.amountCents,
        message: d.messageHidden ? null : (d.message ?? null),
        confirmedAt: ts.toISOString(),
        timeLabel: formatTimeLabel(ts),
      };
    });
    return {
      config,
      isVip: Boolean(user?.supporterVipUntil && user.supporterVipUntil > now),
      supporterVipUntil: user?.supporterVipUntil ?? null,
      latest,
      leaderboards: { week, month, year },
    };
  }
  async getAdminSummary() {
    const now = new Date();
    const config = await this.getPublicConfig();
    const [
      confirmedCount,
      confirmedAmount,
      pendingCount,
      donorRows,
      activeVipUsers,
      today,
      month,
    ] = await Promise.all([
      this.prisma.donation.count({ where: { status: 'PAID' } }),
      this.prisma.donation.aggregate({
        where: { status: 'PAID' },
        _sum: { amountCents: true },
      }),
      this.prisma.donation.count({ where: { status: 'PENDING' } }),
      this.prisma.donation.findMany({
        where: { status: 'PAID' },
        distinct: ['userId'],
        select: { userId: true },
      }),
      this.prisma.user.count({ where: { supporterVipUntil: { gt: now } } }),
      this.prisma.donation.aggregate({
        where: {
          status: 'PAID',
          confirmedAt: { gte: startOfSaoPauloDay(now) },
        },
        _sum: { amountCents: true },
      }),
      this.prisma.donation.aggregate({
        where: {
          status: 'PAID',
          confirmedAt: { gte: startOfSaoPauloPeriod(now, 'month') },
        },
        _sum: { amountCents: true },
      }),
    ]);
    return {
      config,
      livePixAvailable: config.livePixAvailable,
      totals: {
        confirmedCount,
        confirmedAmountCents: confirmedAmount._sum.amountCents ?? 0,
        pendingCount,
        uniqueDonors: donorRows.length,
        activeVipUsers,
      },
      recentPeriod: {
        todayAmountCents: today._sum.amountCents ?? 0,
        monthAmountCents: month._sum.amountCents ?? 0,
      },
    };
  }
  getAdminConfig() {
    return this.config();
  }
  async updateAdminConfig(dto: UpdateDonationConfigDto) {
    const next = { ...(await this.config()), ...dto };
    if (
      next.minAmountCents > next.maxAmountCents ||
      next.suggestedAmountsCents.some(
        (n) => n < next.minAmountCents || n > next.maxAmountCents,
      ) ||
      next.featuredAmountCents < next.minAmountCents ||
      next.featuredAmountCents > next.maxAmountCents
    )
      throw new BadRequestException('Configuração inconsistente.');
    return this.prisma.siteSetting
      .upsert({
        where: { key: 'donations.config' },
        create: { key: 'donations.config', value: JSON.stringify(next) },
        update: { value: JSON.stringify(next) },
      })
      .then(() => next);
  }
  async listAdminDonations(q: ListAdminDonationsQueryDto) {
    const page = q.page ?? 1,
      limit = q.limit ?? 20;
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search
        ? {
            OR: [
              { id: { contains: q.search, mode: 'insensitive' as const } },
              { message: { contains: q.search, mode: 'insensitive' as const } },
              {
                user: {
                  OR: [
                    {
                      email: {
                        contains: q.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      name: {
                        contains: q.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      userName: {
                        contains: q.search,
                        mode: 'insensitive' as const,
                      },
                    },
                  ],
                },
              },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.donation.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, userName: true, email: true },
          },
        },
      }),
      this.prisma.donation.count({ where }),
    ]);
    return {
      data: data.map((d) => this.adminItem(d)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
  private adminItem(d: {
    id: string;
    amountCents: number;
    status: string;
    message: string | null;
    anonymous: boolean;
    messageHidden: boolean;
    nameHidden: boolean;
    vipDays: number;
    confirmedAt: Date | null;
    createdAt: Date;
    user: {
      id: string;
      name: string | null;
      userName: string | null;
      email: string;
    };
  }) {
    return {
      id: d.id,
      amountCents: d.amountCents,
      status: d.status,
      message: d.message,
      anonymous: d.anonymous,
      messageHidden: d.messageHidden,
      nameHidden: d.nameHidden,
      vipDays: d.vipDays,
      confirmedAt: d.confirmedAt,
      createdAt: d.createdAt,
      user: d.user,
    };
  }
  async moderateDonation(id: string, dto: ModerateDonationDto) {
    const exists = await this.prisma.donation.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException();
    const updated = await this.prisma.donation.update({
      where: { id },
      data: dto,
      include: {
        user: { select: { id: true, name: true, userName: true, email: true } },
      },
    });
    return this.adminItem(updated);
  }
}

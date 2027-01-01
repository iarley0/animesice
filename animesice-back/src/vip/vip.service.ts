import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  DiscordRoleSyncStatus,
  NotificationType,
  Prisma,
  VipOrderStatus,
} from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { DiscordService } from '@/discord/discord.service';
import { NotificationService } from '@/notification/notification.service';
import { MailService } from '@/mail/mail.service';
import { startOfSaoPauloPeriod } from '@/donations/donations.time';
import {
  VIP_PAYMENT_PROVIDER,
  type VipPaymentProvider,
} from './vip-payment-provider.interface';
import { VIP_PERKS_DEFAULTS, computeVipEntitlement } from './vip.entitlement';
import {
  AdminGrantVipDto,
  AdminRevokeVipDto,
  CreateVipCheckoutDto,
  ListAdminVipOrdersQueryDto,
  ListAdminVipSubscribersQueryDto,
  UpdateVipConfigDto,
  UpdateVipCosmeticsDto,
  UpdateVipPackageDto,
} from './dto/vip.dto';

const MS_PER_DAY = 86_400_000;
const ORDER_TTL_MS = 1_800_000;
const VIP_CONFIG_SETTING_KEY = 'vip.config';

export interface VipConfig {
  maxAccumulatedDays: number;
  expiryReminderDays: number;
  adblockMode: 'off' | 'soft' | 'hard';
  adblockCountdownSeconds: number;
  adblockSnoozeMinutes: number;
  discordInviteUrl: string;
  gachaDailyBonusPct: number;
  gachaWatchCrystalsPct: number;
  gachaExtraSpinsPerHour: number;
  gachaMarketTaxPct: number;
  animeRequestVoteWeight: number;
}

const VIP_CONFIG_DEFAULTS: VipConfig = {
  maxAccumulatedDays: 365,
  expiryReminderDays: 3,
  adblockMode: 'soft',
  adblockCountdownSeconds: 8,
  adblockSnoozeMinutes: 30,
  discordInviteUrl: 'https://discord.gg/jnwvQhtABa',
  ...VIP_PERKS_DEFAULTS,
};

const DEFAULT_PACKAGES = [
  {
    code: 'basic-30d',
    label: 'Mensal (30 dias)',
    durationDays: 30,
    priceCents: 600,
    active: true,
    sort: 1,
  },
  {
    code: 'basic-90d',
    label: 'Trimestral (90 dias)',
    durationDays: 90,
    priceCents: 1620,
    active: false,
    sort: 2,
  },
  {
    code: 'basic-365d',
    label: 'Anual (365 dias)',
    durationDays: 365,
    priceCents: 6000,
    active: false,
    sort: 3,
  },
] as const;

export interface LivePixVipWebhookPayload {
  reference?: string;
  event?: string;
  resource?: { reference?: string };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class VipService {
  private readonly logger = new Logger(VipService.name);
  private catalogInitPromise: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(VIP_PAYMENT_PROVIDER)
    private readonly paymentProvider: VipPaymentProvider,
    private readonly configService: ConfigService,
    private readonly discord: DiscordService,
    private readonly notifications: NotificationService,
    private readonly mail: MailService,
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

  async ensureDefaultCatalog(): Promise<void> {
    if (!this.catalogInitPromise) {
      this.catalogInitPromise = this.seedDefaultCatalog().catch((err) => {
        this.catalogInitPromise = null;
        throw err;
      });
    }
    await this.catalogInitPromise;
  }

  private async seedDefaultCatalog(): Promise<void> {
    const plan = await this.prisma.vipPlan.upsert({
      where: { slug: 'vip-basico' },
      update: {},
      create: {
        slug: 'vip-basico',
        name: 'VIP Básico',
        description:
          'Remova todos os anúncios, ganhe badge exclusivo no perfil e cargo automático no Discord.',
        badgeLabel: 'VIP',
        tier: 'BASIC',
        active: true,
        sort: 1,
      },
    });
    for (const pkg of DEFAULT_PACKAGES) {
      await this.prisma.vipPackage.upsert({
        where: { code: pkg.code },
        update: {},
        create: {
          planId: plan.id,
          code: pkg.code,
          label: pkg.label,
          durationDays: pkg.durationDays,
          priceCents: pkg.priceCents,
          active: pkg.active,
          sort: pkg.sort,
        },
      });
    }
  }

  async config(): Promise<VipConfig> {
    const row = await this.prisma.siteSetting.findUnique({
      where: { key: VIP_CONFIG_SETTING_KEY },
    });
    try {
      const parsed = row?.value
        ? (JSON.parse(row.value) as Partial<VipConfig>)
        : {};
      return {
        ...VIP_CONFIG_DEFAULTS,
        ...parsed,
        discordInviteUrl:
          parsed.discordInviteUrl?.trim() || this.discord.inviteUrl,
      };
    } catch {
      return {
        ...VIP_CONFIG_DEFAULTS,
        discordInviteUrl: this.discord.inviteUrl,
      };
    }
  }

  async getAdblockPublicConfig() {
    await this.ensureDefaultCatalog();
    const [cfg, basicMonthly] = await Promise.all([
      this.config(),
      this.prisma.vipPackage.findFirst({
        where: { active: true, plan: { active: true } },
        orderBy: [{ durationDays: 'asc' }, { sort: 'asc' }],
        select: { priceCents: true, durationDays: true, label: true },
      }),
    ]);
    return {
      mode: cfg.adblockMode,
      countdownSeconds: cfg.adblockCountdownSeconds,
      snoozeMinutes: cfg.adblockSnoozeMinutes,
      basicMonthlyPriceCents: basicMonthly?.priceCents ?? 600,
      basicMonthlyDurationDays: basicMonthly?.durationDays ?? 30,
    };
  }

  async getPublicData(userId?: string) {
    await this.ensureDefaultCatalog();
    const [cfg, plans, user] = await Promise.all([
      this.config(),
      this.prisma.vipPlan.findMany({
        where: { active: true },
        orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
        include: {
          packages: {
            where: { active: true },
            orderBy: [{ sort: 'asc' }, { durationDays: 'asc' }],
          },
        },
      }),
      userId
        ? this.prisma.user.findUnique({
            where: { id: userId },
            select: {
              role: true,
              vipTier: true,
              vipExpiresAt: true,
              vipAccumulatedDays: true,
              vipNameStyle: true,
              vipAvatarFrame: true,
              supporterVipUntil: true,
              discordUserId: true,
              discordUsername: true,
              discordAvatar: true,
              discordLinkedAt: true,
              discordRoleSyncStatus: true,
              discordRoleSyncedAt: true,
            },
          })
        : Promise.resolve(null),
    ]);

    return {
      config: {
        ...cfg,
        paymentAvailable: this.paymentProvider.isConfigured(),
        discordOAuthAvailable: this.discord.isOAuthConfigured(),
        discordBotAvailable: this.discord.isBotConfigured(),
      },
      plans: plans.map((plan) => ({
        id: plan.id,
        slug: plan.slug,
        name: plan.name,
        description: plan.description,
        badgeLabel: plan.badgeLabel,
        tier: plan.tier,
        packages: plan.packages.map((pkg) => ({
          id: pkg.id,
          code: pkg.code,
          label: pkg.label,
          durationDays: pkg.durationDays,
          priceCents: pkg.priceCents,
        })),
      })),
      userStatus: user
        ? {
            ...computeVipEntitlement(user),
            discord: {
              linked: Boolean(user.discordUserId),
              discordUsername: user.discordUsername,
              discordAvatar: user.discordAvatar,
              discordLinkedAt: user.discordLinkedAt,
              syncStatus: user.discordRoleSyncStatus,
              syncedAt: user.discordRoleSyncedAt,
            },
          }
        : null,
    };
  }

  async createCheckout(userId: string, dto: CreateVipCheckoutDto) {
    await this.ensureDefaultCatalog();
    if (!this.paymentProvider.isConfigured()) {
      throw new ServiceUnavailableException(
        'Pagamento indisponível no momento. Tente novamente.',
      );
    }

    const pkg = await this.prisma.vipPackage.findFirst({
      where: {
        code: dto.packageCode,
        active: true,
        plan: { active: true },
      },
      include: { plan: true },
    });
    if (!pkg) {
      throw new BadRequestException('Pacote VIP não encontrado ou inativo.');
    }

    const prior = await this.prisma.vipOrder.findUnique({
      where: {
        userId_idempotencyKey: { userId, idempotencyKey: dto.idempotencyKey },
      },
    });
    if (prior) {
      if (prior.packageId !== pkg.id || prior.amountCents !== pkg.priceCents) {
        throw new ConflictException('Chave de idempotência já utilizada.');
      }
      if (prior.status === VipOrderStatus.PENDING && !prior.checkoutUrl) {
        throw new ConflictException(
          'Checkout ainda está sendo criado. Tente novamente.',
        );
      }
      return this.orderDto(prior);
    }

    const [cfg, user] = await Promise.all([
      this.config(),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { vipExpiresAt: true },
      }),
    ]);

    const nowMs = Date.now();
    const baseMs =
      user.vipExpiresAt && user.vipExpiresAt.getTime() > nowMs
        ? user.vipExpiresAt.getTime()
        : nowMs;
    const projectedMs = baseMs + pkg.durationDays * MS_PER_DAY;
    const maxMs = nowMs + cfg.maxAccumulatedDays * MS_PER_DAY;
    if (projectedMs > maxMs) {
      const maxMonths = Math.floor(cfg.maxAccumulatedDays / 30);
      throw new BadRequestException(
        `Limite máximo de ${maxMonths} meses (${cfg.maxAccumulatedDays} dias) de VIP acumulado atingido.`,
      );
    }

    let order;
    try {
      order = await this.prisma.vipOrder.create({
        data: {
          userId,
          packageId: pkg.id,
          planSlug: pkg.plan.slug,
          tier: pkg.plan.tier,
          durationDays: pkg.durationDays,
          amountCents: pkg.priceCents,
          provider: this.paymentProvider.providerName,
          idempotencyKey: dto.idempotencyKey,
          expiresAt: new Date(nowMs + ORDER_TTL_MS),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const concurrent = await this.prisma.vipOrder.findUnique({
          where: {
            userId_idempotencyKey: {
              userId,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });
        if (concurrent) {
          if (
            concurrent.packageId !== pkg.id ||
            concurrent.amountCents !== pkg.priceCents
          ) {
            throw new ConflictException('Chave de idempotência já utilizada.');
          }
          if (
            concurrent.status === VipOrderStatus.PENDING &&
            !concurrent.checkoutUrl
          ) {
            throw new ConflictException(
              'Checkout ainda está sendo criado. Tente novamente.',
            );
          }
          return this.orderDto(concurrent);
        }
      }
      throw error;
    }

    try {
      const frontend = (
        this.configService.get<string>('FRONTEND_URL') ??
        'https://animesice.app'
      ).replace(/\/+$/, '');
      const payment = await this.paymentProvider.createCheckout(
        pkg.priceCents,
        `${frontend}/vip?order=${order.id}`,
      );
      return this.orderDto(
        await this.prisma.vipOrder.update({
          where: { id: order.id },
          data: {
            reference: payment.reference,
            checkoutUrl: payment.checkoutUrl,
          },
        }),
      );
    } catch (error) {
      await this.prisma.vipOrder.update({
        where: { id: order.id },
        data: { status: VipOrderStatus.EXPIRED },
      });
      throw error;
    }
  }

  private orderDto(o: {
    id: string;
    planSlug: string;
    tier: string;
    durationDays: number;
    amountCents: number;
    status: VipOrderStatus;
    provider: string;
    checkoutUrl: string | null;
    expiresAt: Date | null;
    confirmedAt: Date | null;
    reversedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: o.id,
      planSlug: o.planSlug,
      tier: o.tier,
      durationDays: o.durationDays,
      amountCents: o.amountCents,
      status: o.status,
      provider: o.provider,
      checkoutUrl: o.checkoutUrl,
      expiresAt: o.expiresAt,
      confirmedAt: o.confirmedAt,
      reversedAt: o.reversedAt,
      createdAt: o.createdAt,
    };
  }

  async settleOrder(orderId: string): Promise<void> {
    const settledUserId = await this.runSerializableWithRetry(async (tx) => {
      const result = await tx.vipOrder.updateMany({
        where: { id: orderId, status: VipOrderStatus.PENDING },
        data: { status: VipOrderStatus.PAID, confirmedAt: new Date() },
      });
      if (result.count !== 1) return null;

      const order = await tx.vipOrder.findUniqueOrThrow({
        where: { id: orderId },
      });
      const user = await tx.user.findUniqueOrThrow({
        where: { id: order.userId },
        select: { vipExpiresAt: true, discordUserId: true },
      });

      const now = new Date();
      const base =
        user.vipExpiresAt && user.vipExpiresAt > now ? user.vipExpiresAt : now;
      const nextExpiresAt = new Date(
        base.getTime() + order.durationDays * MS_PER_DAY,
      );

      await tx.user.update({
        where: { id: order.userId },
        data: {
          vipTier: order.tier,
          vipExpiresAt: nextExpiresAt,
          vipAccumulatedDays: { increment: order.durationDays },
          vipExpiryNotifiedFor: null,
          vipReminderClaimedAt: null,
          ...(user.discordUserId
            ? { discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING }
            : {}),
        },
      });
      return order.userId;
    });

    if (settledUserId) {
      await this.discord.syncUserRole(settledUserId).catch(() => undefined);
    }
  }

  async reverseOrderByReference(reference: string): Promise<boolean> {
    const order = await this.prisma.vipOrder.findUnique({
      where: { reference },
    });
    if (!order) return false;

    const reversedUserId = await this.runSerializableWithRetry(async (tx) => {
      if (order.status === VipOrderStatus.PENDING) {
        const cancelled = await tx.vipOrder.updateMany({
          where: { id: order.id, status: VipOrderStatus.PENDING },
          data: { status: VipOrderStatus.REVERSED, reversedAt: new Date() },
        });
        if (cancelled.count) return null;
      }
      const changed = await tx.vipOrder.updateMany({
        where: { id: order.id, status: VipOrderStatus.PAID },
        data: { status: VipOrderStatus.REVERSED, reversedAt: new Date() },
      });
      if (changed.count !== 1) return null;

      const user = await tx.user.findUniqueOrThrow({
        where: { id: order.userId },
        select: { vipExpiresAt: true, vipAccumulatedDays: true },
      });

      const now = new Date();
      const nextExpiresAt =
        user.vipExpiresAt &&
        user.vipExpiresAt.getTime() - order.durationDays * MS_PER_DAY >
          now.getTime()
          ? new Date(
              user.vipExpiresAt.getTime() - order.durationDays * MS_PER_DAY,
            )
          : null;

      await tx.user.update({
        where: { id: order.userId },
        data: {
          vipExpiresAt: nextExpiresAt,
          ...(nextExpiresAt === null ? { vipTier: null } : {}),
          vipAccumulatedDays: Math.max(
            0,
            user.vipAccumulatedDays - order.durationDays,
          ),
          vipReminderClaimedAt: null,
        },
      });
      return order.userId;
    });

    if (reversedUserId) {
      await this.discord.syncUserRole(reversedUserId).catch(() => undefined);
    }
    return true;
  }

  async getOrderStatus(userId: string, orderId: string) {
    const order = await this.prisma.vipOrder.findFirst({
      where: { id: orderId, userId },
    });
    if (!order) {
      throw new NotFoundException('Pedido VIP não encontrado.');
    }
    if (
      order.status === VipOrderStatus.PENDING &&
      order.reference &&
      (await this.paymentProvider.isPaid(order.reference, order.amountCents))
    ) {
      await this.settleOrder(order.id);
    } else if (
      order.status === VipOrderStatus.PENDING &&
      order.expiresAt &&
      order.expiresAt < new Date()
    ) {
      await this.prisma.vipOrder.updateMany({
        where: { id: order.id, status: VipOrderStatus.PENDING },
        data: { status: VipOrderStatus.EXPIRED },
      });
    }

    const [fresh, user] = await Promise.all([
      this.prisma.vipOrder.findUniqueOrThrow({ where: { id: order.id } }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          role: true,
          vipTier: true,
          vipExpiresAt: true,
          vipAccumulatedDays: true,
          vipNameStyle: true,
          vipAvatarFrame: true,
          supporterVipUntil: true,
        },
      }),
    ]);

    return {
      ...this.orderDto(fresh),
      entitlement: computeVipEntitlement(user),
    };
  }

  async handleWebhook(
    secret: string | undefined,
    body: LivePixVipWebhookPayload,
  ) {
    const expected =
      this.configService.get<string>('LIVEPIX_WEBHOOK_SECRET') ?? '';
    const a = Buffer.from(secret ?? '');
    const b = Buffer.from(expected);
    if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException();
    }
    await this.handleVerifiedWebhookEvent(body);
    return { ok: true };
  }

  async handleVerifiedWebhookEvent(
    body: LivePixVipWebhookPayload,
  ): Promise<boolean> {
    const reference = body.reference ?? body.resource?.reference;
    if (!reference) return false;
    const order = await this.prisma.vipOrder.findUnique({
      where: { reference },
    });
    if (!order) return false;

    if (body.event === 'payment.reversed') {
      await this.reverseOrderByReference(reference);
      return true;
    }
    if (
      order.status === VipOrderStatus.PENDING &&
      (await this.paymentProvider.isPaid(reference, order.amountCents))
    ) {
      await this.settleOrder(order.id);
    }
    return true;
  }

  @Cron('0 */6 * * *')
  async sendExpiryReminders(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    const cfg = await this.config();
    if (cfg.expiryReminderDays <= 0) return;

    const now = new Date();
    const threshold = new Date(
      now.getTime() + cfg.expiryReminderDays * MS_PER_DAY,
    );
    const claimCutoff = new Date(now.getTime() - 15 * 60_000);
    const frontendUrl = (
      this.configService.get<string>('FRONTEND_URL') ?? 'https://animesice.app'
    ).replace(/\/+$/, '');

    const PAGE_SIZE = 100;
    const MAX_PAGES = 50;
    let cursor: { vipExpiresAt: Date; id: string } | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
      const candidates = await this.prisma.user.findMany({
        where: {
          vipExpiresAt: { gt: now, lte: threshold },
          OR: [
            { vipReminderClaimedAt: null },
            { vipReminderClaimedAt: { lt: claimCutoff } },
          ],
          ...(cursor
            ? {
                AND: [
                  {
                    OR: [
                      { vipExpiresAt: { gt: cursor.vipExpiresAt } },
                      {
                        vipExpiresAt: cursor.vipExpiresAt,
                        id: { gt: cursor.id },
                      },
                    ],
                  },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          email: true,
          name: true,
          userName: true,
          vipExpiresAt: true,
          vipExpiryNotifiedFor: true,
        },
        orderBy: [{ vipExpiresAt: 'asc' }, { id: 'asc' }],
        take: PAGE_SIZE,
      });

      if (candidates.length === 0) break;

      for (const user of candidates) {
        if (!user.vipExpiresAt) continue;
        if (
          user.vipExpiryNotifiedFor &&
          user.vipExpiryNotifiedFor.getTime() >= user.vipExpiresAt.getTime()
        ) {
          continue;
        }

        const claimed = await this.prisma.user.updateMany({
          where: {
            id: user.id,
            OR: [
              { vipReminderClaimedAt: null },
              {
                vipReminderClaimedAt: { lt: claimCutoff },
              },
            ],
          },
          data: { vipReminderClaimedAt: now },
        });
        if (claimed.count === 0) continue;

        const dateLabel = user.vipExpiresAt.toLocaleDateString('pt-BR');
        const displayName = user.name?.trim() || user.userName || 'assinante';

        const notified = await this.notifications
          .create({
            userId: user.id,
            type: NotificationType.SYSTEM,
            title: 'Seu AnimeSice VIP vence em breve',
            body: `Seu plano VIP fica ativo até ${dateLabel}. Renove em /vip para manter seus benefícios e seu cargo no Discord.`,
            linkUrl: '/vip',
          })
          .then(() => true)
          .catch(() => false);

        const emailed = await this.mail
          .send({
            to: user.email,
            subject: 'Seu AnimeSice VIP vence em breve',
            html: `
            <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
              <h2>AnimesIce VIP</h2>
              <p>Olá, ${escapeHtml(displayName)}!</p>
              <p>Seu plano <strong>AnimeSice VIP</strong> vence em <strong>${escapeHtml(dateLabel)}</strong>.</p>
              <p>Para continuar navegando sem anúncios e manter seu badge e cargo no Discord, renove antes do vencimento:</p>
              <p style="margin: 20px 0;">
                <a href="${escapeHtml(`${frontendUrl}/vip`)}" style="display: inline-block; background: #14b8a6; color: #0b0d12; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-weight: bold;">
                  Renovar VIP
                </a>
              </p>
            </div>
          `,
            text: `Seu AnimeSice VIP vence em ${dateLabel}. Renove em ${frontendUrl}/vip.`,
          })
          .catch(() => false);

        if (notified || emailed) {
          await this.prisma.user
            .update({
              where: { id: user.id },
              data: {
                vipExpiryNotifiedFor: user.vipExpiresAt,
                vipReminderClaimedAt: user.vipExpiresAt,
              },
            })
            .catch((err: unknown) => {
              this.logger.warn(
                `Falha ao gravar vipExpiryNotifiedFor para ${user.id}: ${err instanceof Error ? err.name : 'UnknownError'}`,
              );
            });
        }
      }

      if (candidates.length < PAGE_SIZE) break;
      const last = candidates[candidates.length - 1];
      if (!last?.vipExpiresAt) break;
      cursor = { vipExpiresAt: last.vipExpiresAt, id: last.id };
    }
  }

  // ── Admin ──────────────────────────────────────────────────────────

  async getAdminSummary() {
    await this.ensureDefaultCatalog();
    const now = new Date();
    const [
      cfg,
      plans,
      discord,
      activePaidVipUsers,
      paidOrdersCount,
      pendingOrdersCount,
      totalRevenue,
      monthRevenue,
    ] = await Promise.all([
      this.config(),
      this.prisma.vipPlan.findMany({
        orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
        include: {
          packages: {
            orderBy: [{ sort: 'asc' }, { durationDays: 'asc' }],
          },
        },
      }),
      this.discord.getAdminHealth(),
      this.prisma.user.count({ where: { vipExpiresAt: { gt: now } } }),
      this.prisma.vipOrder.count({ where: { status: VipOrderStatus.PAID } }),
      this.prisma.vipOrder.count({ where: { status: VipOrderStatus.PENDING } }),
      this.prisma.vipOrder.aggregate({
        where: { status: VipOrderStatus.PAID },
        _sum: { amountCents: true },
      }),
      this.prisma.vipOrder.aggregate({
        where: {
          status: VipOrderStatus.PAID,
          confirmedAt: { gte: startOfSaoPauloPeriod(now, 'month') },
        },
        _sum: { amountCents: true },
      }),
    ]);

    return {
      config: cfg,
      paymentAvailable: this.paymentProvider.isConfigured(),
      discord,
      plans,
      totals: {
        activePaidVipUsers,
        paidOrdersCount,
        pendingOrdersCount,
        totalRevenueCents: totalRevenue._sum.amountCents ?? 0,
        monthRevenueCents: monthRevenue._sum.amountCents ?? 0,
      },
    };
  }

  async updateAdminConfig(dto: UpdateVipConfigDto) {
    const current = await this.config();
    const next: VipConfig = {
      ...current,
      ...dto,
      discordInviteUrl:
        dto.discordInviteUrl?.trim() || current.discordInviteUrl,
    };
    await this.prisma.siteSetting.upsert({
      where: { key: VIP_CONFIG_SETTING_KEY },
      create: { key: VIP_CONFIG_SETTING_KEY, value: JSON.stringify(next) },
      update: { value: JSON.stringify(next) },
    });
    return next;
  }

  async updatePackage(id: string, dto: UpdateVipPackageDto) {
    await this.ensureDefaultCatalog();
    const existing = await this.prisma.vipPackage.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Pacote VIP não encontrado.');
    }
    return this.prisma.vipPackage.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.durationDays !== undefined
          ? { durationDays: dto.durationDays }
          : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
  }

  async listAdminOrders(q: ListAdminVipOrdersQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const search = q.search?.trim();
    const where: Prisma.VipOrderWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(search
        ? {
            OR: [
              { id: { contains: search, mode: 'insensitive' } },
              {
                user: {
                  OR: [
                    { email: { contains: search, mode: 'insensitive' } },
                    { name: { contains: search, mode: 'insensitive' } },
                    { userName: { contains: search, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.vipOrder.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, userName: true, email: true },
          },
          package: { select: { code: true, label: true } },
        },
      }),
      this.prisma.vipOrder.count({ where }),
    ]);

    return {
      data: data.map((order) => ({
        ...this.orderDto(order),
        user: order.user,
        package: order.package,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listAdminSubscribers(q: ListAdminVipSubscribersQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const now = new Date();
    const filter = q.filter ?? 'active';
    const search = q.search?.trim();

    const filterWhere: Prisma.UserWhereInput =
      filter === 'active'
        ? { vipExpiresAt: { gt: now } }
        : filter === 'expired'
          ? { vipExpiresAt: { lte: now } }
          : {
              OR: [
                { vipExpiresAt: { not: null } },
                { vipAccumulatedDays: { gt: 0 } },
              ],
            };

    const where: Prisma.UserWhereInput = {
      ...filterWhere,
      ...(search
        ? {
            OR: [
              { id: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { userName: { contains: search, mode: 'insensitive' } },
              { discordUsername: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ vipExpiresAt: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          email: true,
          name: true,
          userName: true,
          vipTier: true,
          vipExpiresAt: true,
          vipAccumulatedDays: true,
          discordUserId: true,
          discordUsername: true,
          discordRoleSyncStatus: true,
          discordRoleSyncedAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users.map((user) => ({
        ...user,
        ...computeVipEntitlement(user, now.getTime()),
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async grantVip(dto: AdminGrantVipDto) {
    const raw = dto.userIdentifier.trim();
    const cleanedHandle = raw.replace(/^@/, '').toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { id: raw },
          { email: { equals: raw.toLowerCase(), mode: 'insensitive' } },
          { userName: cleanedHandle },
        ],
      },
      select: {
        id: true,
        vipExpiresAt: true,
        discordUserId: true,
      },
    });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const cfg = await this.config();
    const nowMs = Date.now();
    const baseMs =
      user.vipExpiresAt && user.vipExpiresAt.getTime() > nowMs
        ? user.vipExpiresAt.getTime()
        : nowMs;
    const maxMs = nowMs + cfg.maxAccumulatedDays * MS_PER_DAY;
    const projectedMs = Math.min(maxMs, baseMs + dto.days * MS_PER_DAY);
    if (projectedMs <= baseMs) {
      throw new BadRequestException(
        `Usuário já atingiu o teto de ${cfg.maxAccumulatedDays} dias de VIP acumulado.`,
      );
    }

    const addedDays = Math.max(
      1,
      Math.round((projectedMs - baseMs) / MS_PER_DAY),
    );
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        vipTier: dto.tier?.trim() || 'BASIC',
        vipExpiresAt: new Date(projectedMs),
        vipAccumulatedDays: { increment: addedDays },
        vipExpiryNotifiedFor: null,
        vipReminderClaimedAt: null,
        ...(user.discordUserId
          ? { discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING }
          : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        userName: true,
        vipTier: true,
        vipExpiresAt: true,
        vipAccumulatedDays: true,
        discordUserId: true,
        discordUsername: true,
        discordRoleSyncStatus: true,
      },
    });

    await this.discord.syncUserRole(user.id).catch(() => undefined);
    this.logger.log(
      `Admin concedeu ${addedDays}d VIP para ${user.id}${dto.reason ? ` (${dto.reason})` : ''}`,
    );

    return {
      ...updated,
      ...computeVipEntitlement(updated),
    };
  }

  async revokeVip(dto: AdminRevokeVipDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        vipTier: null,
        vipExpiresAt: null,
        vipExpiryNotifiedFor: null,
        vipReminderClaimedAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        userName: true,
        vipTier: true,
        vipExpiresAt: true,
        vipAccumulatedDays: true,
        discordUserId: true,
        discordUsername: true,
        discordRoleSyncStatus: true,
      },
    });

    await this.discord.syncUserRole(user.id).catch(() => undefined);
    this.logger.log(
      `Admin revogou VIP de ${user.id}${dto.reason ? ` (${dto.reason})` : ''}`,
    );

    return {
      ...updated,
      ...computeVipEntitlement(updated),
    };
  }

  async updateCosmetics(userId: string, dto: UpdateVipCosmeticsDto) {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, vipExpiresAt: true },
    });
    if (!current) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    if (!current.vipExpiresAt || current.vipExpiresAt.getTime() <= Date.now()) {
      throw new ForbiddenException(
        'Personalização VIP exclusiva para assinantes ativos.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.vipNameStyle !== undefined
          ? { vipNameStyle: dto.vipNameStyle }
          : {}),
        ...(dto.vipAvatarFrame !== undefined
          ? { vipAvatarFrame: dto.vipAvatarFrame }
          : {}),
      },
      select: {
        role: true,
        vipTier: true,
        vipExpiresAt: true,
        vipAccumulatedDays: true,
        vipNameStyle: true,
        vipAvatarFrame: true,
        supporterVipUntil: true,
      },
    });

    return computeVipEntitlement(updated);
  }
}

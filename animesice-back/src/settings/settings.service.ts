import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/notification/notification.service';
import {
  NotificationType,
  NotificationChannel,
  Prisma,
  Role,
} from '@prisma/client';
import { AuthService } from '@/auth/auth.service';
import { UpdateSiteSettingsDto, UpdatePrivacyDto } from './dto/settings.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly authService: AuthService,
  ) {}

  // ── Personal settings: account ────────────────────────────────────────

  async getAccountSettings(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        userName: true,
        role: true,
        isVerified: true,
        avatar: true,
        bio: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return user;
  }

  async changeEmail(userId: string, newEmail: string, password: string) {
    return this.authService.requestEmailChange(userId, newEmail, password);
  }

  async confirmEmailChange(token: string) {
    return this.authService.confirmEmailChange(token);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    return this.authService.changePassword(
      userId,
      currentPassword,
      newPassword,
    );
  }

  async updateProfile(userId: string, name?: string, userName?: string) {
    return this.authService.updateProfile(userId, name, userName);
  }

  // ── Personal settings: privacy ──────────────────────────────────────

  async getPrivacySettings(userId: string) {
    const [privacy, privateListsCount] = await this.prisma.$transaction([
      this.prisma.privacySettings.upsert({
        where: { userId },
        update: {},
        create: { userId },
        select: {
          profilePublic: true,
          showActivity: true,
          showFavorites: true,
          showRatings: true,
          showGacha: true,
          showDiscord: true,
        },
      }),
      this.prisma.userAnimeList.count({
        where: { userId, private: true },
      }),
    ]);

    return {
      ...privacy,
      privateAnimeLists: privateListsCount,
    };
  }

  async updatePrivacySettings(userId: string, dto: UpdatePrivacyDto) {
    await this.prisma.privacySettings.upsert({
      where: { userId },
      update: {
        ...(dto.profilePublic !== undefined
          ? { profilePublic: dto.profilePublic }
          : {}),
        ...(dto.showActivity !== undefined
          ? { showActivity: dto.showActivity }
          : {}),
        ...(dto.showFavorites !== undefined
          ? { showFavorites: dto.showFavorites }
          : {}),
        ...(dto.showRatings !== undefined
          ? { showRatings: dto.showRatings }
          : {}),
        ...(dto.showGacha !== undefined ? { showGacha: dto.showGacha } : {}),
        ...(dto.showDiscord !== undefined
          ? { showDiscord: dto.showDiscord }
          : {}),
      },
      create: {
        userId,
        ...(dto.profilePublic !== undefined
          ? { profilePublic: dto.profilePublic }
          : {}),
        ...(dto.showActivity !== undefined
          ? { showActivity: dto.showActivity }
          : {}),
        ...(dto.showFavorites !== undefined
          ? { showFavorites: dto.showFavorites }
          : {}),
        ...(dto.showRatings !== undefined
          ? { showRatings: dto.showRatings }
          : {}),
        ...(dto.showGacha !== undefined ? { showGacha: dto.showGacha } : {}),
        ...(dto.showDiscord !== undefined
          ? { showDiscord: dto.showDiscord }
          : {}),
      },
    });

    return this.getPrivacySettings(userId);
  }

  // ── Personal settings: notifications ──────────────────────────────────

  async getNotificationPreferences(userId: string) {
    return this.notificationService.getPreferences(userId);
  }

  async updateNotificationPreference(
    userId: string,
    typeId: NotificationType,
    channel: NotificationChannel,
    enabled: boolean,
  ) {
    return this.notificationService.updatePreference(
      userId,
      typeId,
      channel,
      enabled,
    );
  }

  // ── Site settings (ADMIN, SUPERADMIN) ─────────────────────────────────
  // Persistidas no DB (model SiteSetting) com fallback p/ env vars quando a
  // chave nunca foi gravada.

  private publicSettingsCache: {
    value: Awaited<ReturnType<SettingsService['getSiteSettings']>>;
    expiresAt: number;
  } | null = null;
  private publicSettingsCacheVersion = 0;

  private static readonly DEFAULT_EXOCLICK_VAST_URL =
    'https://s.magsrv.com/v1/vast.php?idz=6157422';

  private static readonly SITE_SETTING_KEYS = [
    'SITE_NAME',
    'SITE_DESCRIPTION',
    'REGISTRATION_OPEN',
    'MAINTENANCE_MODE',
    'EXOCLICK_PREROLL_ENABLED',
    'EXOCLICK_PREROLL_MOBILE_ENABLED',
    'EXOCLICK_PREROLL_VAST_URL',
    'EXOCLICK_PREROLL_SKIP_AFTER_SEC',
    'EXOCLICK_PREROLL_TIMEOUT_MS',
    'EXOCLICK_PREROLL_COOLDOWN_MIN',
    'EXOCLICK_POPUNDER_DESKTOP_ENABLED',
    'MONETAG_ENABLED',
  ] as const;

  private static readonly PUBLIC_SETTINGS_TTL_MS = 60_000;

  private static parseBooleanSetting(
    raw: string | null | undefined,
    fallback: boolean,
  ): boolean {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  }

  private static parseIntSetting(
    raw: string | null | undefined,
    fallback: number,
    min: number,
    max: number,
  ): number {
    if (raw === null || raw === undefined || raw.trim() === '') return fallback;
    const parsed = Number(raw.trim());
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
      return fallback;
    }
    return parsed;
  }

  private static parseHttpsUrlSetting(
    raw: string | null | undefined,
    fallback: string,
  ): string {
    if (raw === null || raw === undefined || raw.trim() === '') return fallback;
    const trimmed = raw.trim();
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' ? trimmed : fallback;
    } catch {
      return fallback;
    }
  }

  async getPublicSiteSettings() {
    const now = Date.now();
    if (this.publicSettingsCache && this.publicSettingsCache.expiresAt > now) {
      return this.publicSettingsCache.value;
    }
    const version = this.publicSettingsCacheVersion;
    const value = await this.getSiteSettings();
    if (this.publicSettingsCacheVersion === version) {
      this.publicSettingsCache = {
        value,
        expiresAt: Date.now() + SettingsService.PUBLIC_SETTINGS_TTL_MS,
      };
    }
    return value;
  }

  async getSiteSettings() {
    const rows = await this.prisma.siteSetting.findMany({
      where: { key: { in: [...SettingsService.SITE_SETTING_KEYS] } },
    });
    const stored = new Map(rows.map((r) => [r.key, r.value]));

    return {
      siteName: stored.get('SITE_NAME') ?? process.env.SITE_NAME ?? 'AnimesIce',
      siteDescription:
        stored.get('SITE_DESCRIPTION') ??
        process.env.SITE_DESCRIPTION ??
        'Catálogo de animes com streaming',
      registrationOpen:
        stored.get('REGISTRATION_OPEN') !== undefined
          ? stored.get('REGISTRATION_OPEN') !== 'false'
          : process.env.REGISTRATION_OPEN !== 'false',
      maintenanceMode:
        stored.get('MAINTENANCE_MODE') !== undefined
          ? stored.get('MAINTENANCE_MODE') === 'true'
          : process.env.MAINTENANCE_MODE === 'true',
      exoclickPrerollEnabled: SettingsService.parseBooleanSetting(
        stored.get('EXOCLICK_PREROLL_ENABLED'),
        true,
      ),
      exoclickPrerollMobileEnabled: SettingsService.parseBooleanSetting(
        stored.get('EXOCLICK_PREROLL_MOBILE_ENABLED'),
        true,
      ),
      exoclickPrerollVastUrl: SettingsService.parseHttpsUrlSetting(
        stored.get('EXOCLICK_PREROLL_VAST_URL'),
        SettingsService.DEFAULT_EXOCLICK_VAST_URL,
      ),
      exoclickPrerollSkipAfterSec: SettingsService.parseIntSetting(
        stored.get('EXOCLICK_PREROLL_SKIP_AFTER_SEC'),
        5,
        0,
        60,
      ),
      exoclickPrerollTimeoutMs: SettingsService.parseIntSetting(
        stored.get('EXOCLICK_PREROLL_TIMEOUT_MS'),
        2500,
        500,
        15000,
      ),
      exoclickPrerollCooldownMin: SettingsService.parseIntSetting(
        stored.get('EXOCLICK_PREROLL_COOLDOWN_MIN'),
        30,
        0,
        1440,
      ),
      exoclickPopunderDesktopEnabled: SettingsService.parseBooleanSetting(
        stored.get('EXOCLICK_POPUNDER_DESKTOP_ENABLED'),
        true,
      ),
      monetagEnabled: SettingsService.parseBooleanSetting(
        stored.get('MONETAG_ENABLED'),
        false,
      ),
    };
  }

  async updateSiteSettings(dto: UpdateSiteSettingsDto) {
    const entries: Array<[string, string]> = [];
    if (dto.siteName !== undefined) entries.push(['SITE_NAME', dto.siteName]);
    if (dto.siteDescription !== undefined)
      entries.push(['SITE_DESCRIPTION', dto.siteDescription]);
    if (dto.registrationOpen !== undefined)
      entries.push([
        'REGISTRATION_OPEN',
        dto.registrationOpen ? 'true' : 'false',
      ]);
    if (dto.maintenanceMode !== undefined)
      entries.push([
        'MAINTENANCE_MODE',
        dto.maintenanceMode ? 'true' : 'false',
      ]);
    if (dto.exoclickPrerollEnabled !== undefined)
      entries.push([
        'EXOCLICK_PREROLL_ENABLED',
        dto.exoclickPrerollEnabled ? 'true' : 'false',
      ]);
    if (dto.exoclickPrerollMobileEnabled !== undefined)
      entries.push([
        'EXOCLICK_PREROLL_MOBILE_ENABLED',
        dto.exoclickPrerollMobileEnabled ? 'true' : 'false',
      ]);
    if (dto.exoclickPrerollVastUrl !== undefined)
      entries.push(['EXOCLICK_PREROLL_VAST_URL', dto.exoclickPrerollVastUrl]);
    if (dto.exoclickPrerollSkipAfterSec !== undefined)
      entries.push([
        'EXOCLICK_PREROLL_SKIP_AFTER_SEC',
        String(dto.exoclickPrerollSkipAfterSec),
      ]);
    if (dto.exoclickPrerollTimeoutMs !== undefined)
      entries.push([
        'EXOCLICK_PREROLL_TIMEOUT_MS',
        String(dto.exoclickPrerollTimeoutMs),
      ]);
    if (dto.exoclickPrerollCooldownMin !== undefined)
      entries.push([
        'EXOCLICK_PREROLL_COOLDOWN_MIN',
        String(dto.exoclickPrerollCooldownMin),
      ]);
    if (dto.exoclickPopunderDesktopEnabled !== undefined)
      entries.push([
        'EXOCLICK_POPUNDER_DESKTOP_ENABLED',
        dto.exoclickPopunderDesktopEnabled ? 'true' : 'false',
      ]);
    if (dto.monetagEnabled !== undefined)
      entries.push(['MONETAG_ENABLED', dto.monetagEnabled ? 'true' : 'false']);

    if (entries.length > 0) {
      const values = Prisma.join(
        entries.map(([key, value]) => Prisma.sql`(${key}, ${value})`),
      );
      await this.prisma.$executeRaw`
        INSERT INTO "SiteSetting" ("key", "value")
        VALUES ${values}
        ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"
      `;
      this.publicSettingsCache = null;
      this.publicSettingsCacheVersion += 1;
    }

    return this.getSiteSettings();
  }

  // ── Admin settings: user management (ADMIN, SUPERADMIN) ──────────────

  async listUsersForAdmin(
    page: number = 1,
    limit: number = 20,
    search?: string,
  ) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (page - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { userName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          name: true,
          userName: true,
          role: true,
          isVerified: true,
          suspendedUntil: true,
          suspendedReason: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        total,
        page,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getUserDetailForAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        userName: true,
        role: true,
        isVerified: true,
        avatar: true,
        bio: true,
        suspendedUntil: true,
        suspendedReason: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            comments: true,
            ratings: true,
            favorites: true,
            watchHistories: true,
            reportsFiled: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return user;
  }

  async deleteUser(userId: string, adminId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (user.id === adminId) {
      throw new ForbiddenException('Você não pode excluir a si mesmo.');
    }

    if (user.role === 'SUPERADMIN') {
      throw new ForbiddenException(
        'Não é possível excluir um SUPERADMIN. Remova o cargo primeiro.',
      );
    }

    // Fix phantom vote counters before cascade-deleting vote records.
    const [userVotes, userUpvotes] = await Promise.all([
      this.prisma.animeRequestVote.findMany({
        where: { userId },
        select: { requestId: true },
      }),
      this.prisma.siteFeedbackUpvote.findMany({
        where: { userId },
        select: { feedbackId: true },
      }),
    ]);

    if (userVotes.length > 0) {
      const requestIds = [...new Set(userVotes.map((v) => v.requestId))];
      await this.prisma.$transaction(
        requestIds.map((id) =>
          this.prisma.animeRequest.update({
            where: { id },
            data: {
              voteCount: {
                decrement: userVotes.filter((v) => v.requestId === id).length,
              },
            },
          }),
        ),
      );
    }
    if (userUpvotes.length > 0) {
      const feedbackIds = [...new Set(userUpvotes.map((v) => v.feedbackId))];
      await this.prisma.$transaction(
        feedbackIds.map((id) =>
          this.prisma.siteFeedback.update({
            where: { id },
            data: {
              upvotes: {
                decrement: userUpvotes.filter((v) => v.feedbackId === id)
                  .length,
              },
            },
          }),
        ),
      );
    }

    await this.prisma.user.delete({ where: { id: userId } });
    return { message: 'Usuário excluído com sucesso.' };
  }

  async updateUserRole(
    userId: string,
    role: Role,
    adminId: string,
    adminRole?: Role,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (user.id === adminId) {
      throw new ForbiddenException('Você não pode alterar seu próprio cargo.');
    }

    // Apenas SUPERADMIN pode promover para SUPERADMIN.
    if (
      (role === 'SUPERADMIN' || user.role === 'SUPERADMIN') &&
      adminRole !== 'SUPERADMIN'
    ) {
      throw new ForbiddenException(
        'Apenas SUPERADMIN pode atribuir o cargo de SUPERADMIN.',
      );
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { role },
      select: {
        id: true,
        email: true,
        name: true,
        userName: true,
        role: true,
      },
    });
  }

  async getDashboardStats() {
    const [
      totalUsers,
      totalAnimes,
      totalEpisodes,
      totalComments,
      totalPosts,
      pendingReports,
      totalRatings,
      totalFavorites,
      pendingFeedbacks,
      pendingAnimeRequests,
      totalWatchHistories,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.anime.count(),
      this.prisma.episode.count(),
      this.prisma.comment.count(),
      this.prisma.post.count(),
      this.prisma.report.count({ where: { status: 'PENDING' } }),
      this.prisma.rating.count(),
      this.prisma.favorite.count(),
      this.prisma.siteFeedback.count({
        where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      }),
      this.prisma.animeRequest.count({
        where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      }),
      this.prisma.watchHistory.count(),
    ]);

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [newUsersThisWeek, newPostsThisWeek, newCommentsThisWeek] =
      await Promise.all([
        this.prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
        this.prisma.post.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
        this.prisma.comment.count({
          where: { createdAt: { gte: sevenDaysAgo } },
        }),
      ]);

    const [suspendedUsers, adminUsers] = await Promise.all([
      this.prisma.user.count({
        where: {
          suspendedUntil: { gt: now },
        },
      }),
      this.prisma.user.count({
        where: { role: { in: ['ADMIN', 'SUPERADMIN'] } },
      }),
    ]);

    return {
      totals: {
        users: totalUsers,
        animes: totalAnimes,
        episodes: totalEpisodes,
        comments: totalComments,
        posts: totalPosts,
        ratings: totalRatings,
        favorites: totalFavorites,
        watchHistories: totalWatchHistories,
      },
      moderation: {
        pendingReports,
        suspendedUsers,
        pendingFeedbacks,
        pendingAnimeRequests,
      },
      weekly: {
        newUsers: newUsersThisWeek,
        newPosts: newPostsThisWeek,
        newComments: newCommentsThisWeek,
      },
      admins: adminUsers,
    };
  }
}

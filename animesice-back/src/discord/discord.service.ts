import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { DiscordRoleSyncStatus } from '@prisma/client';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';

const DISCORD_API_URL = 'https://discord.com/api/v10';
const DISCORD_OAUTH_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const DISCORD_OAUTH_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const STATE_TTL_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_DISCORD_INVITE_URL = 'https://discord.gg/jnwvQhtABa';

interface DiscordStatePayload {
  userId: string;
  nonce: string;
  exp: number;
}

interface DiscordTokenResponse {
  access_token?: unknown;
}

interface DiscordMeResponse {
  id?: unknown;
  username?: unknown;
  global_name?: unknown;
  avatar?: unknown;
}

@Injectable()
export class DiscordService {
  private readonly logger = new Logger(DiscordService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private get clientId(): string {
    return (this.configService.get<string>('DISCORD_CLIENT_ID') ?? '').trim();
  }

  private get clientSecret(): string {
    return (
      this.configService.get<string>('DISCORD_CLIENT_SECRET') ?? ''
    ).trim();
  }

  private get redirectUri(): string {
    const explicit = (
      this.configService.get<string>('DISCORD_REDIRECT_URI') ?? ''
    ).trim();
    if (explicit) return explicit;
    const publicBackend = (
      this.configService.get<string>('PUBLIC_BACKEND_URL') ??
      this.configService.get<string>('BACKEND_URL') ??
      'http://localhost:3000'
    )
      .trim()
      .replace(/\/+$/, '');
    const apiPrefix = (
      this.configService.get<string>('API_PREFIX') ?? 'api'
    ).replace(/^\/|\/$/g, '');
    return `${publicBackend}/${apiPrefix}/discord/oauth/callback`;
  }

  private get botToken(): string {
    return (this.configService.get<string>('DISCORD_BOT_TOKEN') ?? '').trim();
  }

  private get guildId(): string {
    return (this.configService.get<string>('DISCORD_GUILD_ID') ?? '').trim();
  }

  private get vipRoleId(): string {
    return (this.configService.get<string>('DISCORD_VIP_ROLE_ID') ?? '').trim();
  }

  private get stateSecret(): string {
    return (this.configService.get<string>('JWT_ACCESS_SECRET') ?? '').trim();
  }

  private get frontendUrl(): string {
    return (
      this.configService.get<string>('FRONTEND_URL') ?? 'https://animesice.app'
    )
      .trim()
      .replace(/\/+$/, '');
  }

  get inviteUrl(): string {
    const explicit = (
      this.configService.get<string>('DISCORD_INVITE_URL') ?? ''
    ).trim();
    return explicit || DEFAULT_DISCORD_INVITE_URL;
  }

  isOAuthConfigured(): boolean {
    return Boolean(
      this.clientId &&
      this.clientSecret &&
      this.redirectUri &&
      this.stateSecret,
    );
  }

  isBotConfigured(): boolean {
    return Boolean(this.botToken && this.guildId && this.vipRoleId);
  }

  createOAuthUrl(userId: string): { url: string } {
    if (!this.isOAuthConfigured()) {
      throw new ServiceUnavailableException(
        'Vínculo com o Discord indisponível no momento.',
      );
    }
    const state = this.signState({
      userId,
      nonce: randomUUID(),
      exp: Date.now() + STATE_TTL_MS,
    });
    const url = new URL(DISCORD_OAUTH_AUTHORIZE_URL);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('scope', 'identify');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'consent');
    return { url: url.toString() };
  }

  signState(payload: DiscordStatePayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const sig = createHmac('sha256', this.stateSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyState(state: string): string | null {
    if (!this.stateSecret || !state) return null;
    const parts = state.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = createHmac('sha256', this.stateSecret)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as Partial<DiscordStatePayload>;
      if (
        typeof parsed.userId !== 'string' ||
        !parsed.userId ||
        typeof parsed.exp !== 'number' ||
        !Number.isFinite(parsed.exp) ||
        parsed.exp <= Date.now()
      ) {
        return null;
      }
      return parsed.userId;
    } catch {
      return null;
    }
  }

  async handleOAuthCallback(
    code: string | undefined,
    state: string | undefined,
    oauthError: string | undefined,
  ): Promise<string> {
    const baseRedirect = `${this.frontendUrl}/vip`;
    if (oauthError || !code || !state || !this.isOAuthConfigured()) {
      return `${baseRedirect}?discord=error`;
    }
    const userId = this.verifyState(state);
    if (!userId) {
      return `${baseRedirect}?discord=error`;
    }

    try {
      const tokenRes = await fetch(DISCORD_OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.clientId,
          client_secret: this.clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: this.redirectUri,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!tokenRes.ok) {
        await tokenRes.body?.cancel().catch(() => undefined);
        this.logger.warn(`Discord OAuth token HTTP ${tokenRes.status}`);
        return `${baseRedirect}?discord=error`;
      }
      const tokenPayload = (await tokenRes.json()) as DiscordTokenResponse;
      if (
        typeof tokenPayload.access_token !== 'string' ||
        !tokenPayload.access_token
      ) {
        return `${baseRedirect}?discord=error`;
      }

      const meRes = await fetch(`${DISCORD_API_URL}/users/@me`, {
        headers: { authorization: `Bearer ${tokenPayload.access_token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!meRes.ok) {
        await meRes.body?.cancel().catch(() => undefined);
        this.logger.warn(`Discord /users/@me HTTP ${meRes.status}`);
        return `${baseRedirect}?discord=error`;
      }
      const me = (await meRes.json()) as DiscordMeResponse;
      if (typeof me.id !== 'string' || !/^\d{15,22}$/.test(me.id)) {
        return `${baseRedirect}?discord=error`;
      }

      const existingOwner = await this.prisma.user.findUnique({
        where: { discordUserId: me.id },
        select: { id: true },
      });
      if (existingOwner && existingOwner.id !== userId) {
        return `${baseRedirect}?discord=conflict`;
      }

      const currentUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, vipExpiresAt: true },
      });
      if (!currentUser) {
        return `${baseRedirect}?discord=error`;
      }

      const rawUsername =
        typeof me.global_name === 'string' && me.global_name.trim()
          ? me.global_name.trim()
          : typeof me.username === 'string' && me.username.trim()
            ? me.username.trim()
            : `discord_${me.id.slice(-4)}`;
      const discordUsername = rawUsername.slice(0, 64);
      const discordAvatar =
        typeof me.avatar === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(me.avatar)
          ? me.avatar
          : null;
      const isPaidVip = Boolean(
        currentUser.vipExpiresAt &&
        currentUser.vipExpiresAt.getTime() > Date.now(),
      );

      await this.prisma.user.update({
        where: { id: userId },
        data: {
          discordUserId: me.id,
          discordUsername,
          discordAvatar,
          discordLinkedAt: new Date(),
          discordRoleSyncStatus: isPaidVip
            ? DiscordRoleSyncStatus.PENDING
            : DiscordRoleSyncStatus.IDLE,
          discordRoleSyncedAt: null,
        },
      });

      if (isPaidVip && this.isBotConfigured()) {
        await this.syncUserRole(userId).catch(() => undefined);
      }

      return `${baseRedirect}?discord=linked`;
    } catch (err) {
      this.logger.warn(
        `Discord OAuth callback falhou: ${err instanceof Error ? err.message : 'erro desconhecido'}`,
      );
      return `${baseRedirect}?discord=error`;
    }
  }

  async getStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        discordUserId: true,
        discordUsername: true,
        discordAvatar: true,
        discordLinkedAt: true,
        discordRoleSyncStatus: true,
        discordRoleSyncedAt: true,
      },
    });
    return {
      oauthConfigured: this.isOAuthConfigured(),
      botConfigured: this.isBotConfigured(),
      inviteUrl: this.inviteUrl,
      linked: Boolean(user?.discordUserId),
      discordUserId: user?.discordUserId ?? null,
      discordUsername: user?.discordUsername ?? null,
      discordAvatar: user?.discordAvatar ?? null,
      discordLinkedAt: user?.discordLinkedAt ?? null,
      syncStatus: user?.discordRoleSyncStatus ?? DiscordRoleSyncStatus.UNLINKED,
      syncedAt: user?.discordRoleSyncedAt ?? null,
    };
  }

  async unlinkDiscord(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        discordUserId: true,
        discordRoleSyncStatus: true,
      },
    });
    if (
      user?.discordUserId &&
      this.isBotConfigured() &&
      user.discordRoleSyncStatus === DiscordRoleSyncStatus.SYNCED
    ) {
      await this.callRoleApi('DELETE', user.discordUserId).catch(
        () => undefined,
      );
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        discordUserId: null,
        discordUsername: null,
        discordAvatar: null,
        discordLinkedAt: null,
        discordRoleSyncStatus: DiscordRoleSyncStatus.UNLINKED,
        discordRoleSyncedAt: null,
      },
    });
    return this.getStatus(userId);
  }

  async syncUserRole(userId: string): Promise<{
    status: DiscordRoleSyncStatus;
    rateLimited?: boolean;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        discordUserId: true,
        vipExpiresAt: true,
        discordRoleSyncStatus: true,
      },
    });
    if (!user || !user.discordUserId) {
      if (
        user &&
        user.discordRoleSyncStatus !== DiscordRoleSyncStatus.UNLINKED
      ) {
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            discordRoleSyncStatus: DiscordRoleSyncStatus.UNLINKED,
            discordRoleSyncedAt: null,
          },
        });
      }
      return { status: DiscordRoleSyncStatus.UNLINKED };
    }

    const shouldHaveRole = Boolean(
      user.vipExpiresAt && user.vipExpiresAt.getTime() > Date.now(),
    );

    if (!this.isBotConfigured()) {
      const nextStatus = shouldHaveRole
        ? DiscordRoleSyncStatus.PENDING
        : DiscordRoleSyncStatus.IDLE;
      if (user.discordRoleSyncStatus !== nextStatus) {
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            discordRoleSyncStatus: nextStatus,
            discordRoleSyncedAt: null,
          },
        });
      }
      return { status: nextStatus };
    }

    try {
      const res = await this.callRoleApi(
        shouldHaveRole ? 'PUT' : 'DELETE',
        user.discordUserId,
      );
      if (res.status === 204 || res.status === 200) {
        const nextStatus = shouldHaveRole
          ? DiscordRoleSyncStatus.SYNCED
          : DiscordRoleSyncStatus.IDLE;
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            discordRoleSyncStatus: nextStatus,
            discordRoleSyncedAt: shouldHaveRole ? new Date() : null,
          },
        });
        return { status: nextStatus };
      }

      if (res.status === 404) {
        const nextStatus = shouldHaveRole
          ? DiscordRoleSyncStatus.NOT_IN_GUILD
          : DiscordRoleSyncStatus.IDLE;
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            discordRoleSyncStatus: nextStatus,
            discordRoleSyncedAt: null,
          },
        });
        return { status: nextStatus };
      }

      if (res.status === 429) {
        this.logger.warn(`Discord rate limit ao sincronizar usuário ${userId}`);
        await this.prisma.user.update({
          where: { id: userId },
          data: { discordRoleSyncStatus: DiscordRoleSyncStatus.FAILED },
        });
        return { status: DiscordRoleSyncStatus.FAILED, rateLimited: true };
      }

      this.logger.warn(
        `Discord role API respondeu HTTP ${res.status} para usuário ${userId}`,
      );
      await this.prisma.user.update({
        where: { id: userId },
        data: { discordRoleSyncStatus: DiscordRoleSyncStatus.FAILED },
      });
      return { status: DiscordRoleSyncStatus.FAILED };
    } catch (err) {
      this.logger.warn(
        `Discord role API falhou para usuário ${userId}: ${err instanceof Error ? err.message : 'erro desconhecido'}`,
      );
      await this.prisma.user.update({
        where: { id: userId },
        data: { discordRoleSyncStatus: DiscordRoleSyncStatus.FAILED },
      });
      return { status: DiscordRoleSyncStatus.FAILED };
    }
  }

  private async callRoleApi(method: 'PUT' | 'DELETE', discordUserId: string) {
    const url = `${DISCORD_API_URL}/guilds/${encodeURIComponent(this.guildId)}/members/${encodeURIComponent(discordUserId)}/roles/${encodeURIComponent(this.vipRoleId)}`;
    const res = await fetch(url, {
      method,
      headers: {
        authorization: `Bot ${this.botToken}`,
        'x-audit-log-reason':
          method === 'PUT'
            ? 'AnimeSice VIP ativo'
            : 'AnimeSice VIP expirado ou revogado',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    await res.body?.cancel().catch(() => undefined);
    return res;
  }

  @Cron('*/15 * * * *')
  async reconcileDiscordRoles(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || !this.isBotConfigured()) {
      return;
    }
    const now = new Date();
    const toGrant = await this.prisma.user.findMany({
      where: {
        discordUserId: { not: null },
        vipExpiresAt: { gt: now },
        discordRoleSyncStatus: {
          in: [
            DiscordRoleSyncStatus.PENDING,
            DiscordRoleSyncStatus.NOT_IN_GUILD,
            DiscordRoleSyncStatus.FAILED,
            DiscordRoleSyncStatus.IDLE,
          ],
        },
      },
      select: { id: true },
      take: 50,
    });
    for (const user of toGrant) {
      const outcome = await this.syncUserRole(user.id);
      if (outcome.rateLimited) return;
    }

    const toRevoke = await this.prisma.user.findMany({
      where: {
        discordUserId: { not: null },
        OR: [{ vipExpiresAt: null }, { vipExpiresAt: { lte: now } }],
        discordRoleSyncStatus: {
          in: [DiscordRoleSyncStatus.SYNCED, DiscordRoleSyncStatus.FAILED],
        },
      },
      select: { id: true },
      take: 50,
    });
    for (const user of toRevoke) {
      const outcome = await this.syncUserRole(user.id);
      if (outcome.rateLimited) return;
    }
  }

  async getAdminHealth() {
    const [linkedUsers, syncedRoles, notInGuild, pendingOrFailed] =
      await Promise.all([
        this.prisma.user.count({ where: { discordUserId: { not: null } } }),
        this.prisma.user.count({
          where: { discordRoleSyncStatus: DiscordRoleSyncStatus.SYNCED },
        }),
        this.prisma.user.count({
          where: { discordRoleSyncStatus: DiscordRoleSyncStatus.NOT_IN_GUILD },
        }),
        this.prisma.user.count({
          where: {
            discordRoleSyncStatus: {
              in: [DiscordRoleSyncStatus.PENDING, DiscordRoleSyncStatus.FAILED],
            },
          },
        }),
      ]);
    return {
      oauthConfigured: this.isOAuthConfigured(),
      botConfigured: this.isBotConfigured(),
      inviteUrl: this.inviteUrl,
      linkedUsers,
      syncedRoles,
      notInGuild,
      pendingOrFailed,
    };
  }
}

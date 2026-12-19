import { ServiceUnavailableException } from '@nestjs/common';
import { DiscordRoleSyncStatus } from '@prisma/client';
import { DiscordService } from './discord.service';

describe('DiscordService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
  };
  const envMap: Record<string, string> = {
    DISCORD_CLIENT_ID: 'client-id',
    DISCORD_CLIENT_SECRET: 'client-secret',
    DISCORD_REDIRECT_URI:
      'https://api.animesice.app/api/discord/oauth/callback',
    DISCORD_BOT_TOKEN: 'bot-token',
    DISCORD_GUILD_ID: 'guild-1',
    DISCORD_VIP_ROLE_ID: 'role-1',
    JWT_ACCESS_SECRET: 'super-secret-jwt-access-key-32-chars',
    FRONTEND_URL: 'https://animesice.app',
  };
  const config = {
    get: jest.fn((key: string) => envMap[key]),
  };

  let service: DiscordService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetAllMocks();
    config.get.mockImplementation((key: string) => envMap[key]);
    service = new DiscordService(
      prisma as unknown as import('@/prisma/prisma.service').PrismaService,
      config as unknown as import('@nestjs/config').ConfigService,
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('generates and verifies HMAC-signed OAuth2 state without storing tokens', () => {
    const { url } = service.createOAuthUrl('user-1');
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://discord.com');
    expect(parsed.searchParams.get('scope')).toBe('identify');
    const state = parsed.searchParams.get('state') ?? '';
    expect(service.verifyState(state)).toBe('user-1');
    expect(service.verifyState(`${state}tamper`)).toBeNull();
  });

  it('throws ServiceUnavailableException when Discord OAuth env vars are missing', () => {
    config.get.mockReturnValue('');
    expect(() => service.createOAuthUrl('user-1')).toThrow(
      ServiceUnavailableException,
    );
  });

  it('links Discord account on valid callback and syncs role if VIP is active', async () => {
    const state = service.signState({
      userId: 'user-1',
      nonce: 'n1',
      exp: Date.now() + 60_000,
    });
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ access_token: 'discord-access-token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            id: '123456789012345678',
            username: 'iarley',
            global_name: 'Iarley',
            avatar: 'abc123',
          }),
      })
      .mockResolvedValueOnce({
        status: 204,
        body: { cancel: jest.fn().mockResolvedValue(undefined) },
      });
    global.fetch = fetchMock;

    prisma.user.findUnique
      .mockResolvedValueOnce(null) // no conflict
      .mockResolvedValueOnce({
        id: 'user-1',
        vipExpiresAt: new Date(Date.now() + 86_400_000),
      })
      .mockResolvedValueOnce({
        id: 'user-1',
        discordUserId: '123456789012345678',
        vipExpiresAt: new Date(Date.now() + 86_400_000),
        discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
      });
    prisma.user.update.mockResolvedValue({});

    const redirect = await service.handleOAuthCallback(
      'auth-code',
      state,
      undefined,
    );

    expect(redirect).toBe('https://animesice.app/vip?discord=linked');
    expect(prisma.user.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          discordUserId: '123456789012345678',
          discordUsername: 'Iarley',
          discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
        }),
      }),
    );
    expect(prisma.user.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          discordRoleSyncStatus: DiscordRoleSyncStatus.SYNCED,
        }),
      }),
    );
  });

  it('redirects with conflict when Discord ID belongs to another user', async () => {
    const state = service.signState({
      userId: 'user-1',
      nonce: 'n1',
      exp: Date.now() + 60_000,
    });
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ access_token: 'tok' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ id: '123456789012345678', username: 'other' }),
      });

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'user-2' });

    const redirect = await service.handleOAuthCallback(
      'code',
      state,
      undefined,
    );
    expect(redirect).toBe('https://animesice.app/vip?discord=conflict');
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('marks NOT_IN_GUILD on 404 when granting role and IDLE on 204/404 when revoking', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 404,
      body: { cancel: jest.fn().mockResolvedValue(undefined) },
    });

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      discordUserId: '123456789012345678',
      vipExpiresAt: new Date(Date.now() + 86_400_000),
      discordRoleSyncStatus: DiscordRoleSyncStatus.PENDING,
    });
    const grantRes = await service.syncUserRole('user-1');
    expect(grantRes.status).toBe(DiscordRoleSyncStatus.NOT_IN_GUILD);

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      discordUserId: '123456789012345678',
      vipExpiresAt: new Date(Date.now() - 1000),
      discordRoleSyncStatus: DiscordRoleSyncStatus.SYNCED,
    });
    const revokeRes = await service.syncUserRole('user-1');
    expect(revokeRes.status).toBe(DiscordRoleSyncStatus.IDLE);
  });

  it('revokes role when unlinking a synced Discord account', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      status: 204,
      body: { cancel: jest.fn().mockResolvedValue(undefined) },
    });
    global.fetch = fetchMock;

    prisma.user.findUnique
      .mockResolvedValueOnce({
        discordUserId: '123456789012345678',
        discordRoleSyncStatus: DiscordRoleSyncStatus.SYNCED,
      })
      .mockResolvedValueOnce({
        discordUserId: null,
        discordUsername: null,
        discordAvatar: null,
        discordLinkedAt: null,
        discordRoleSyncStatus: DiscordRoleSyncStatus.UNLINKED,
        discordRoleSyncedAt: null,
      });

    const status = await service.unlinkDiscord('user-1');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/guilds/guild-1/members/123456789012345678/roles/role-1',
      ),
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(status.linked).toBe(false);
    expect(status.syncStatus).toBe(DiscordRoleSyncStatus.UNLINKED);
  });
});

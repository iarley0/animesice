import { NotFoundException } from '@nestjs/common';
import { NotificationService } from '@/notification/notification.service';
import { NotificationType, NotificationChannel } from '@prisma/client';

function makePrisma() {
  const notification = {
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn(async () => []) as jest.Mock,
    count: jest.fn(async () => 0) as jest.Mock,
    findUnique: jest.fn(async () => null) as jest.Mock,
    groupBy: jest.fn(async () => []) as jest.Mock,
    update: jest.fn(async () => ({})) as jest.Mock,
    updateMany: jest.fn(async () => ({})) as jest.Mock,
    create: jest.fn(async () => ({})) as jest.Mock,
    createMany: jest.fn(async () => ({})) as jest.Mock,
  };
  const notificationPreference = {
    count: jest.fn(async () => 1) as jest.Mock,
    findUnique: jest.fn(async () => null) as jest.Mock,
    findMany: jest.fn(async () => []) as jest.Mock,
    upsert: jest.fn(async () => ({})) as jest.Mock,
    createMany: jest.fn(async () => ({})) as jest.Mock,
  };
  const userAnimeList = {
    findMany: jest.fn(async () => []) as jest.Mock,
  };
  const comment = {
    findUnique: jest.fn(async () => null) as jest.Mock,
  };
  const prisma: any = {
    user: { findMany: jest.fn() },
    notification,
    notificationPreference,
    userAnimeList,
    favorite: { findMany: jest.fn().mockResolvedValue([]) },
    comment,
    $executeRaw: jest.fn(async () => 1) as jest.Mock,
    $transaction: jest.fn(
      async (ops: Promise<unknown>[] | ((tx: any) => Promise<unknown>)) =>
        typeof ops === 'function' ? ops(prisma) : Promise.all(ops),
    ),
  };
  return prisma;
}

describe('NotificationService', () => {
  function build() {
    const prisma = makePrisma();
    const svc = new NotificationService(prisma as any);
    return { svc, prisma };
  }

  const userId = 'user-1';

  describe('list', () => {
    it('deve listar notificações com meta, groups, targetUrl e unreadCount', async () => {
      const { svc, prisma } = build();
      prisma.notification.findMany.mockResolvedValue([
        {
          id: 'n1',
          type: 'NEW_EPISODE',
          linkUrl: '/animes/frieren/1',
          read: false,
        },
      ]);
      prisma.notification.count.mockResolvedValue(10);
      prisma.notificationPreference.count.mockResolvedValue(1);
      prisma.notification.groupBy.mockResolvedValue([
        { type: 'NEW_EPISODE', _count: { _all: 10 } },
      ]);
      const result = await svc.list(userId, 1, 20, false);
      expect(result.data).toEqual([
        {
          id: 'n1',
          type: 'NEW_EPISODE',
          linkUrl: '/animes/frieren/1',
          read: false,
          groupKey: 'NEW_EPISODE',
          targetUrl: '/animes/frieren/1',
          deepLink: '/animes/frieren/1',
        },
      ]);
      expect(result.groups).toEqual([
        expect.objectContaining({
          type: 'NEW_EPISODE',
          groupKey: 'NEW_EPISODE',
          count: 1,
          unreadCount: 10,
        }),
      ]);
      expect(result.unreadCount).toBe(10);
      expect(result.meta.total).toBe(10);
      expect(prisma.notificationPreference.createMany).not.toHaveBeenCalled();
    });

    it('deve aplicar filtro unreadOnly', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.count.mockResolvedValue(1);
      await svc.list(userId, 1, 20, true);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId, read: false } }),
      );
    });

    it('deve semear preferências padrão quando não existirem', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.count.mockResolvedValue(0);
      await svc.list(userId, 1, 20, false);
      expect(prisma.notificationPreference.createMany).toHaveBeenCalled();
    });

    it('deve aplicar cap de limite em 100', async () => {
      const { svc, prisma } = build();
      await svc.list(userId, 1, 999);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 }),
      );
    });

    it('deve retornar resultado vazio quando a transação falhar', async () => {
      const { svc, prisma } = build();
      prisma.$transaction.mockRejectedValue(new Error('database unavailable'));

      await expect(svc.list(userId, 2, 10)).resolves.toEqual({
        data: [],
        groups: [],
        unreadCount: 0,
        meta: { total: 0, page: 2, limit: 10, totalPages: 0 },
      });
    });

    it('deve manter grupos/contagens globais de não lidas ao filtrar por tipo', async () => {
      const { svc, prisma } = build();
      prisma.notification.findMany.mockResolvedValue([
        {
          id: 'n1',
          type: 'NEW_EPISODE',
          linkUrl: '/animes/frieren/1',
          read: false,
        },
      ]);
      prisma.notification.count.mockResolvedValue(1);
      prisma.notification.groupBy.mockResolvedValue([
        { type: 'NEW_EPISODE', _count: { _all: 1 } },
        { type: 'SYSTEM', _count: { _all: 3 } },
      ]);

      const result = await svc.list(userId, 1, 20, false, {
        type: 'NEW_EPISODE',
        groupBy: 'type',
      });

      expect(result.groups).toEqual([
        expect.objectContaining({
          type: 'NEW_EPISODE',
          groupKey: 'NEW_EPISODE',
          count: 1,
          unreadCount: 1,
        }),
        expect.objectContaining({
          type: 'SYSTEM',
          groupKey: 'SYSTEM',
          count: 0,
          unreadCount: 3,
          items: [],
        }),
      ]);
    });
  });

  describe('markAsRead', () => {
    it('deve marcar notificação como lida', async () => {
      const { svc, prisma } = build();
      prisma.notification.findUnique.mockResolvedValue({ id: 'n1', userId });
      prisma.notification.update.mockResolvedValue({ id: 'n1', read: true });
      const result = await svc.markAsRead(userId, 'n1');
      expect(result).toHaveProperty('read', true);
    });

    it('deve lançar NotFoundException se notificação não existir', async () => {
      const { svc } = build();
      await expect(svc.markAsRead(userId, 'x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve lançar NotFoundException se notificação for de outro usuário', async () => {
      const { svc, prisma } = build();
      prisma.notification.findUnique.mockResolvedValue({
        id: 'n1',
        userId: 'outro',
      });
      await expect(svc.markAsRead(userId, 'n1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('markAllAsRead', () => {
    it('deve marcar todas como lidas e retornar mensagem', async () => {
      const { svc, prisma } = build();
      const result = await svc.markAllAsRead(userId);
      expect(result).toEqual({
        message: 'Todas as notificações marcadas como lidas.',
      });
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId, read: false },
        data: { read: true },
      });
    });
  });

  describe('create', () => {
    it('deve criar notificação quando preferência habilitada', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });
      prisma.notification.create.mockResolvedValue({ id: 'n1' });
      const result = await svc.create({
        userId,
        type: NotificationType.SYSTEM,
        title: 'Título',
        body: 'Corpo',
        linkUrl: '/x',
      });
      expect(result).toEqual({ id: 'n1' });
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId, title: 'Título' }),
        }),
      );
    });

    it('deve retornar null quando preferência desabilitada', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.findUnique.mockResolvedValue({
        enabled: false,
      });
      const result = await svc.create({
        userId,
        type: NotificationType.SYSTEM,
        title: 'T',
      });
      expect(result).toBeNull();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('deve assumir habilitado e semear quando não houver preferência', async () => {
      const { svc, prisma } = build();
      prisma.notification.create.mockResolvedValue({ id: 'n1' });
      const result = await svc.create({
        userId,
        type: NotificationType.SYSTEM,
        title: 'T',
      });
      expect(result).toEqual({ id: 'n1' });
      expect(prisma.notificationPreference.createMany).toHaveBeenCalled();
    });
  });

  describe('notifyNewEpisode', () => {
    it('includes favorites once and honors opt-outs', async () => {
      const { svc, prisma } = build();
      const viewer = { userId: 'a', user: { notificationPreferences: [] } };
      prisma.favorite.findMany.mockResolvedValue([
        viewer,
        {
          userId: 'b',
          user: { notificationPreferences: [{ enabled: false }] },
        },
      ]);
      prisma.userAnimeList.findMany.mockResolvedValue([viewer]);
      await svc.notifyNewEpisode('anime', 'Anime', 1, 'slug');
      expect(prisma.notification.createMany).toHaveBeenCalledWith({
        data: [expect.objectContaining({ userId: 'a' })],
      });
    });
    it('deve retornar count 0 sem espectadores', async () => {
      const { svc } = build();
      const result = await svc.notifyNewEpisode('a1', 'Anime', 1, 'slug');
      expect(result).toEqual({ count: 0 });
    });

    it('deve filtrar espectadores com preferência desabilitada', async () => {
      const { svc, prisma } = build();
      prisma.userAnimeList.findMany.mockResolvedValue([
        {
          userId: 'u1',
          user: { notificationPreferences: [{ enabled: false }] },
        },
        {
          userId: 'u2',
          user: { notificationPreferences: [{ enabled: true }] },
        },
        {
          userId: 'u3',
          user: { notificationPreferences: [] },
        },
      ]);
      prisma.notification.createMany.mockResolvedValue({ count: 2 });
      const result = await svc.notifyNewEpisode('a1', 'Anime', 1, 'slug');
      expect(result).toEqual({ count: 2 });
      const arg = prisma.notification.createMany.mock.calls[0][0];
      expect(arg.data.map((n: { userId: string }) => n.userId)).toEqual([
        'u2',
        'u3',
      ]);
      expect(arg.data[0].linkUrl).toBe('/animes/slug/1');
    });

    it('deduplica notificação por userId + episodeId em transação com advisory lock', async () => {
      const { svc, prisma } = build();
      prisma.favorite.findMany.mockResolvedValue([
        { userId: 'u1', user: { notificationPreferences: [] } },
        { userId: 'u2', user: { notificationPreferences: [] } },
      ]);
      prisma.notification.findMany.mockResolvedValue([{ userId: 'u1' }]);
      prisma.notification.createMany.mockResolvedValue({ count: 1 });

      const result = await svc.notifyNewEpisode(
        'a1',
        'Frieren',
        5,
        'frieren',
        'ep-5',
      );
      expect(result).toEqual({ count: 1 });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.notification.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            userId: 'u2',
            targetId: 'ep-5',
            linkUrl: '/animes/frieren/5',
          }),
        ],
      });
    });
  });

  describe('notifyCommentReply', () => {
    it('deve retornar null se parent não existir', async () => {
      const { svc } = build();
      expect(await svc.notifyCommentReply('x', 'Alice')).toBeNull();
    });

    it('deve retornar null se parent for de autor anônimo', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({
        userId: null,
        animeId: null,
        episodeId: null,
      });
      expect(await svc.notifyCommentReply('x', 'Alice')).toBeNull();
    });

    it('deve criar notificação com link do anime', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({
        userId: 'owner',
        animeId: 'a1',
        episodeId: null,
      });
      prisma.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });
      prisma.notification.create.mockResolvedValue({ id: 'n1' });
      const result = await svc.notifyCommentReply('x', 'Alice', 'anime-slug');
      expect(result).toEqual({ id: 'n1' });
      const arg = prisma.notification.create.mock.calls[0][0];
      expect(arg.data.userId).toBe('owner');
      expect(arg.data.linkUrl).toBe('/animes/anime-slug');
    });

    it('deve usar link raiz quando animeSlug ausente', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({
        userId: 'owner',
        animeId: 'a1',
        episodeId: null,
      });
      prisma.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });
      prisma.notification.create.mockResolvedValue({ id: 'n1' });
      await svc.notifyCommentReply('x', 'Alice');
      const arg = prisma.notification.create.mock.calls[0][0];
      expect(arg.data.linkUrl).toBe('/');
    });
  });

  describe('notifyCommentLike', () => {
    it('deve retornar null se comentário não existir', async () => {
      const { svc } = build();
      expect(await svc.notifyCommentLike('x', 'Liker')).toBeNull();
    });

    it('deve retornar null se autor for anônimo', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ userId: null });
      expect(await svc.notifyCommentLike('x', 'Liker')).toBeNull();
    });

    it('deve criar notificação de like', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ userId: 'owner' });
      prisma.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });
      prisma.notification.create.mockResolvedValue({ id: 'n1' });
      const result = await svc.notifyCommentLike('x', 'Liker', 'slug');
      expect(result).toEqual({ id: 'n1' });
      const arg = prisma.notification.create.mock.calls[0][0];
      expect(arg.data.userId).toBe('owner');
      expect(arg.data.linkUrl).toBe('/animes/slug');
      expect(arg.data.type).toBe(NotificationType.COMMENT_LIKE);
    });
  });

  describe('getPreferences', () => {
    it('deve retornar preferências existentes', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.findMany.mockResolvedValue([{ id: 'p1' }]);
      const result = await svc.getPreferences(userId);
      expect(result).toEqual([{ id: 'p1' }]);
    });

    it('deve semear e buscar novamente quando não existirem', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'p1' }]);
      const result = await svc.getPreferences(userId);
      expect(result).toEqual([{ id: 'p1' }]);
      expect(prisma.notificationPreference.createMany).toHaveBeenCalled();
    });
  });

  describe('updatePreference', () => {
    it('deve fazer upsert da preferência', async () => {
      const { svc, prisma } = build();
      prisma.notificationPreference.upsert.mockResolvedValue({
        id: 'p1',
        enabled: false,
      });
      const result = await svc.updatePreference(
        userId,
        NotificationType.SYSTEM,
        NotificationChannel.IN_APP,
        false,
      );
      expect(result).toEqual({ id: 'p1', enabled: false });
      expect(prisma.notificationPreference.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_typeId_channel: {
              userId,
              typeId: NotificationType.SYSTEM,
              channel: NotificationChannel.IN_APP,
            },
          },
        }),
      );
    });
  });
  it('filters mention recipients and delivers the episode link', async () => {
    const { svc, prisma } = build();
    prisma.user.findMany.mockResolvedValue([{ id: 'friend' }]);
    prisma.comment.findUnique.mockResolvedValue({
      episode: { anime: { slug: 'ice' }, number: 2 },
    });
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enabled: true,
    });
    await svc.mentions('u', 'c', '@Snow oi @snow');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: 'u' } }),
      }),
    );
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'MENTION',
        linkUrl: '/animes/ice/2#comment-c',
        userId: 'friend',
      }),
    });
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enabled: false,
    });
    await svc.mentions('u', 'd', '@snow');
    await svc.mentions('u', 'e', 'no mentions');
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  });
});

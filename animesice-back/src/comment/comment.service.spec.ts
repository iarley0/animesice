import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { CommentService } from '@/comment/comment.service';

function makeNotificationService() {
  return {
    notifyCommentReply: jest.fn().mockResolvedValue(undefined),
    notifyCommentLike: jest.fn().mockResolvedValue(undefined),
  };
}

function makePrisma() {
  const comment = {
    findUnique: jest.fn(async () => null) as jest.Mock,
    findMany: jest.fn(async () => []) as jest.Mock,
    count: jest.fn(async () => 0) as jest.Mock,
    create: jest.fn(async () => ({})) as jest.Mock,
    update: jest.fn(async () => ({})) as jest.Mock,
    delete: jest.fn(async () => ({})) as jest.Mock,
  };
  const anime = {
    findUnique: jest.fn(async () => null) as jest.Mock,
  };
  const episode = {
    findUnique: jest.fn(async () => null) as jest.Mock,
  };
  const user = {
    findUnique: jest.fn(async () => null) as jest.Mock,
  };
  const commentLike = {
    findUnique: jest.fn(async () => null) as jest.Mock,
    create: jest.fn(async () => ({})) as jest.Mock,
    delete: jest.fn(async () => ({})) as jest.Mock,
  };
  const prisma = {
    comment,
    anime,
    episode,
    user,
    commentLike,
    moderationAction: { count: jest.fn().mockResolvedValue(0) },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return prisma;
}

describe('CommentService', () => {
  function build() {
    const prisma = makePrisma();
    const notificationService = makeNotificationService();
    const svc = new CommentService(prisma as any, notificationService as any);
    return { svc, prisma, notificationService };
  }

  const userId = 'user-1';

  describe('create', () => {
    it('deve criar comentário sem parentId', async () => {
      const { svc, prisma } = build();
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1' });
      prisma.comment.create.mockResolvedValue({
        id: 'c1',
        content: 'test',
        user: {},
        _count: { likes: 0 },
      });
      const result = await svc.create(userId, {
        content: 'test',
        animeId: 'a1',
      });
      expect(result).toHaveProperty('id', 'c1');
      expect(prisma.comment.create).toHaveBeenCalled();
    });

    it('deve lançar NotFoundException se anime não existir', async () => {
      const { svc } = build();
      await expect(
        svc.create(userId, { content: 'test', animeId: 'inexistente' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar NotFoundException se episódio não existir', async () => {
      const { svc, prisma } = build();
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1' });
      await expect(
        svc.create(userId, { content: 'test', episodeId: 'inexistente' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar NotFoundException se comentário pai não existir', async () => {
      const { svc } = build();
      await expect(
        svc.create(userId, { content: 'test', parentId: 'inexistente' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar BadRequestException se conteúdo vazio', async () => {
      const { svc } = build();
      await expect(svc.create(userId, { content: '   ' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve notificar reply quando parentId é fornecido', async () => {
      const { svc, prisma, notificationService } = build();
      prisma.comment.create.mockResolvedValue({
        id: 'c1',
        content: 'reply',
        user: {},
        _count: { likes: 0 },
      });
      prisma.comment.findUnique.mockResolvedValueOnce({ id: 'parent1' });
      prisma.user.findUnique.mockResolvedValue({ name: 'Alice' });
      prisma.comment.findUnique.mockResolvedValueOnce({
        id: 'parent1',
        animeId: 'a1',
      });
      prisma.anime.findUnique.mockResolvedValue({ slug: 'meu-anime' });
      await svc.create(userId, {
        content: 'reply',
        parentId: 'parent1',
        animeId: 'a1',
      });
      expect(notificationService.notifyCommentReply).toHaveBeenCalledWith(
        'parent1',
        'Alice',
        'meu-anime',
        'c1',
      );
    });

    it('deve sanitizar HTML do conteúdo', async () => {
      const { svc, prisma } = build();
      prisma.comment.create.mockResolvedValue({
        id: 'c1',
        content: 'test',
        user: {},
        _count: { likes: 0 },
      });
      await svc.create(userId, { content: '<b>bold</b> texto' });
      expect(prisma.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ content: 'bold texto' }),
        }),
      );
    });
  });

  describe('findByAnime', () => {
    it('deve listar comentários de um anime', async () => {
      const { svc, prisma } = build();
      await svc.findByAnime('a1', 1, 10);
      expect(prisma.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { animeId: 'a1', parentId: null, status: 'VISIBLE' },
        }),
      );
    });
  });

  describe('findByEpisode', () => {
    it('deve listar comentários de um episódio', async () => {
      const { svc, prisma } = build();
      await svc.findByEpisode('e1', 1, 10);
      expect(prisma.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { episodeId: 'e1', parentId: null, status: 'VISIBLE' },
        }),
      );
    });
  });

  describe('remove', () => {
    it('deve remover comentário do autor', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'c1', userId });
      prisma.comment.delete.mockResolvedValue({ id: 'c1' });
      const result = await svc.remove(userId, 'c1');
      expect(result).toEqual({ id: 'c1' });
    });

    it('deve lançar NotFoundException se comentário não existir', async () => {
      const { svc } = build();
      await expect(svc.remove(userId, 'inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve lançar ForbiddenException se não for o autor', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        userId: 'outro',
      });
      await expect(svc.remove(userId, 'c1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('edit', () => {
    it('deve editar comentário do autor', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'c1', userId });
      prisma.comment.update.mockResolvedValue({ id: 'c1', content: 'novo' });
      const result = await svc.edit(userId, 'c1', { content: 'novo' });
      expect(result).toHaveProperty('id', 'c1');
      expect(prisma.comment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ content: 'novo', edited: true }),
        }),
      );
    });

    it('deve lançar NotFoundException se não existir', async () => {
      const { svc } = build();
      await expect(svc.edit(userId, 'x', { content: 'a' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve lançar ForbiddenException se não for o autor', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        userId: 'outro',
      });
      await expect(svc.edit(userId, 'c1', { content: 'a' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('deve lançar BadRequestException se conteúdo vazio', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'c1', userId });
      await expect(svc.edit(userId, 'c1', { content: '   ' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('toggleLike', () => {
    it('deve curtir comentário e notificar', async () => {
      const { svc, prisma, notificationService } = build();
      prisma.comment.findUnique.mockResolvedValueOnce({ id: 'c1' });
      prisma.commentLike.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue({ name: 'Liker' });
      prisma.comment.findUnique.mockResolvedValueOnce({
        id: 'c1',
        animeId: 'a1',
      });
      prisma.anime.findUnique.mockResolvedValue({ slug: 'anime-slug' });
      const result = await svc.toggleLike(userId, 'c1');
      expect(result).toEqual({ liked: true });
      expect(notificationService.notifyCommentLike).toHaveBeenCalled();
    });

    it('deve descurtir se já curtiu', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'c1' });
      prisma.commentLike.findUnique.mockResolvedValue({
        userId,
        commentId: 'c1',
      });
      const result = await svc.toggleLike(userId, 'c1');
      expect(result).toEqual({ liked: false });
      expect(prisma.commentLike.delete).toHaveBeenCalled();
    });

    it('deve lançar NotFoundException se comentário não existir', async () => {
      const { svc } = build();
      await expect(svc.toggleLike(userId, 'inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findReplies', () => {
    it('deve retornar respostas com meta de paginação', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'parent' });
      const result = await svc.findReplies('parent', 1, 10);
      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('meta');
    });

    it('deve lançar NotFoundException se parent não existir', async () => {
      const { svc } = build();
      await expect(svc.findReplies('inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('VIP author presence', () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000);
    const pastDate = new Date(Date.now() - 86_400_000);

    it('create seleciona PUBLIC_VIP_USER_SELECT e serializa VIP ativo sem vazar vipExpiresAt/vipAccumulatedDays', async () => {
      const { svc, prisma } = build();
      prisma.comment.create.mockResolvedValue({
        id: 'c1',
        content: 'oi',
        user: {
          id: 'u1',
          name: 'Ana',
          userName: 'ana',
          avatar: null,
          vipTier: 'PLUS',
          vipExpiresAt: futureDate,
          vipAccumulatedDays: 95,
          vipNameStyle: 'aurora',
          vipAvatarFrame: 'crystal',
        },
        _count: { likes: 0 },
      });

      const result = await svc.create(userId, { content: 'oi' });

      expect(prisma.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            user: {
              select: expect.objectContaining({
                vipTier: true,
                vipExpiresAt: true,
                vipAccumulatedDays: true,
                vipNameStyle: true,
                vipAvatarFrame: true,
              }),
            },
          }),
        }),
      );
      expect(result.user).toEqual({
        id: 'u1',
        name: 'Ana',
        userName: 'ana',
        avatar: null,
        isVip: true,
        vipTier: 'PLUS',
        vipMonths: 3,
        vipNameStyle: 'aurora',
        vipAvatarFrame: 'crystal',
      });
      expect(result.user).not.toHaveProperty('vipExpiresAt');
      expect(result.user).not.toHaveProperty('vipAccumulatedDays');
    });

    it('create preserva user null sem erro', async () => {
      const { svc, prisma } = build();
      prisma.comment.create.mockResolvedValue({
        id: 'c1',
        content: 'oi',
        user: null,
        _count: { likes: 0 },
      });

      const result = await svc.create(userId, { content: 'oi' });
      expect(result.user).toBeNull();
    });

    it('findByAnime serializa VIP em comentários e replies (incluindo VIP expirado)', async () => {
      const { svc, prisma } = build();
      prisma.comment.findMany.mockResolvedValue([
        {
          id: 'c1',
          content: 'top',
          user: {
            id: 'u1',
            name: 'Vip',
            userName: 'vip',
            avatar: null,
            vipTier: 'PRO',
            vipExpiresAt: futureDate,
            vipAccumulatedDays: 180,
            vipNameStyle: 'prism',
            vipAvatarFrame: 'gold-ring',
          },
          replies: [
            {
              id: 'r1',
              content: 'reply',
              user: {
                id: 'u2',
                name: 'Expired',
                userName: 'expired',
                avatar: null,
                vipTier: 'PLUS',
                vipExpiresAt: pastDate,
                vipAccumulatedDays: 65,
                vipNameStyle: 'aurora',
                vipAvatarFrame: 'crystal',
              },
              _count: { likes: 0 },
            },
          ],
          _count: { likes: 1, replies: 1 },
        },
      ]);

      const result = await svc.findByAnime('a1', 1, 10);

      expect(result[0]!.user).toEqual({
        id: 'u1',
        name: 'Vip',
        userName: 'vip',
        avatar: null,
        isVip: true,
        vipTier: 'PRO',
        vipMonths: 6,
        vipNameStyle: 'prism',
        vipAvatarFrame: 'gold-ring',
      });
      expect(result[0]!.replies[0]!.user).toEqual({
        id: 'u2',
        name: 'Expired',
        userName: 'expired',
        avatar: null,
        isVip: false,
        vipTier: null,
        vipMonths: 2,
        vipNameStyle: null,
        vipAvatarFrame: null,
      });
      expect(result[0]!.user).not.toHaveProperty('vipExpiresAt');
      expect(result[0]!.replies[0]!.user).not.toHaveProperty(
        'vipAccumulatedDays',
      );
    });

    it('edit e findReplies serializam VIP público sem vazar campos privados', async () => {
      const { svc, prisma } = build();
      prisma.comment.findUnique.mockResolvedValue({ id: 'c1', userId });
      prisma.comment.update.mockResolvedValue({
        id: 'c1',
        content: 'editado',
        user: {
          id: 'u1',
          name: 'Ana',
          userName: 'ana',
          avatar: null,
          vipTier: 'BASIC',
          vipExpiresAt: futureDate,
          vipAccumulatedDays: 30,
          vipNameStyle: 'sakura',
          vipAvatarFrame: 'neon-ice',
        },
        _count: { likes: 0 },
      });

      const edited = await svc.edit(userId, 'c1', { content: 'editado' });
      expect(edited.user).toEqual({
        id: 'u1',
        name: 'Ana',
        userName: 'ana',
        avatar: null,
        isVip: true,
        vipTier: 'BASIC',
        vipMonths: 1,
        vipNameStyle: 'sakura',
        vipAvatarFrame: 'neon-ice',
      });
      expect(edited.user).not.toHaveProperty('vipExpiresAt');
      expect(edited.user).not.toHaveProperty('vipAccumulatedDays');

      prisma.comment.findUnique.mockResolvedValue({ id: 'parent-1' });
      prisma.$transaction.mockResolvedValue([
        [
          {
            id: 'r1',
            content: 'resp',
            user: {
              id: 'u2',
              name: 'Bia',
              userName: 'bia',
              avatar: null,
              vipTier: null,
              vipExpiresAt: null,
              vipAccumulatedDays: 0,
              vipNameStyle: null,
              vipAvatarFrame: null,
            },
            _count: { likes: 0 },
          },
        ],
        1,
      ]);

      const replies = await svc.findReplies('parent-1', 1, 10);
      expect(replies.data[0]!.user).toEqual({
        id: 'u2',
        name: 'Bia',
        userName: 'bia',
        avatar: null,
        isVip: false,
        vipTier: null,
        vipMonths: 0,
        vipNameStyle: null,
        vipAvatarFrame: null,
      });
    });
  });
});

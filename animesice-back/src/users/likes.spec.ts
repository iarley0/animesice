import type { PrismaService } from '@/prisma/prisma.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

it('orders visible likes and respects profile activity privacy', async () => {
  const db = {
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'u' }) },
    privacySettings: {
      findUnique: jest
        .fn()
        .mockResolvedValueOnce({ showActivity: false })
        .mockResolvedValueOnce({ profilePublic: false }),
    },
    commentLike: {
      findMany: jest.fn().mockResolvedValue([
        {
          comment: { id: '1', content: 'a', anime: { slug: 'ice' } },
          createdAt: new Date(1),
        },
        {
          comment: {
            id: '2',
            content: 'b',
            episode: { number: 1, anime: { slug: 'ice' } },
          },
          createdAt: new Date(4),
        },
      ]),
    },
    communityListLike: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { list: { title: 'l', slug: 'neve' }, createdAt: new Date(2) },
        ]),
    },
    postLike: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { post: { content: 'c', id: 'post' }, createdAt: new Date(3) },
        ]),
    },
  };
  const api = new UsersController(
    new UsersService(db as unknown as PrismaService),
  );
  expect(await api.likes('u')).toEqual([]);
  expect(await api.likes('u')).toEqual([]);
  expect(db.commentLike.findMany).not.toHaveBeenCalled();
  expect((await api.likes('u')).map((row) => row.href)).toEqual([
    '/animes/ice/1#comment-2',
    '/comunidade/feed#post-post',
    '/comunidade/listas/neve',
    '/animes/ice#comment-1',
  ]);
  expect(db.communityListLike.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { userId: 'u', list: { isPublic: true } },
    }),
  );
});

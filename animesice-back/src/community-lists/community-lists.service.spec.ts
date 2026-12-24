import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CommunityListsService } from './community-lists.service';

const list = {
  id: '1',
  ownerId: 'owner',
  isPublic: false,
  isCollaborative: true,
  collaborators: [{ userId: 'editor' }],
};
const prisma = {
  communityList: {
    findUnique: jest.fn().mockResolvedValue(list),
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    update: jest.fn(),
  },
  communityListCollaborator: {
    findMany: jest.fn().mockResolvedValue(list.collaborators),
  },
  communityListItem: {
    findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
  },
  communityListLike: {
    findUnique: jest.fn(),
    upsert: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue({}),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    count: jest.fn().mockResolvedValue(1),
  },
  communityListSave: {
    findUnique: jest.fn(),
    upsert: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue({}),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    count: jest.fn().mockResolvedValue(0),
  },
  $transaction: jest.fn((arg: unknown) => {
    if (typeof arg === 'function') {
      return (arg as (tx: typeof prisma) => unknown)(prisma);
    }
    return Promise.all(arg as Promise<unknown>[]);
  }),
  user: {
    findUnique: jest.fn().mockResolvedValue(null),
  },
};
const service = new CommunityListsService(
  prisma as unknown as PrismaService,
  { create: jest.fn() } as any,
);
it('hides private lists', async () => {
  await expect(service.getBySlug('test', 'other')).rejects.toThrow(
    NotFoundException,
  );
});
it('reserves visibility for the owner', async () => {
  await expect(
    service.update('editor', 'test', { isPublic: true }),
  ).rejects.toThrow(ForbiddenException);
});
it.each([['a'], ['a', 'a'], ['b', 'foreign']])(
  'rejects invalid order %s',
  async (...ids) => {
    await expect(service.reorderItems('editor', 'test', ids)).rejects.toThrow(
      BadRequestException,
    );
  },
);
it('normalizes collaborator userName before lookup', async () => {
  await expect(
    service.addCollaborator('owner', 'test', '  Alice_Dev  '),
  ).rejects.toThrow(NotFoundException);
  expect(prisma.user.findUnique).toHaveBeenCalledWith({
    where: { userName: 'alice_dev' },
    select: { id: true },
  });
});
it('exposes episodeCount while preserving episodes[]', async () => {
  prisma.communityList.findUnique.mockResolvedValueOnce({
    ...list,
    isPublic: true,
    items: [
      {
        id: 'item-1',
        anime: {
          id: 'a1',
          episodes: [{ id: 'e1' }, { id: 'e2' }],
          _count: { episodes: 12 },
        },
      },
    ],
  });
  const result = await service.getBySlug('test');
  const first = result.items?.[0];
  expect(first).toBeDefined();
  if (!first) throw new Error('expected first item');
  expect(first.anime.episodes).toEqual([{ id: 'e1' }, { id: 'e2' }]);
  expect(first.anime.episodeCount).toBe(12);
});

it('rejects reorder from non-owner/non-editor', async () => {
  await expect(
    service.reorderItems('stranger', 'test', ['a', 'b']),
  ).rejects.toThrow(ForbiddenException);
});

it('filters discovery by author, maps sort aliases, and returns up to 4 mosaicCovers', async () => {
  prisma.communityList.findMany.mockResolvedValueOnce([
    {
      id: 'l1',
      slug: 'top-shonen',
      items: [
        { anime: { coverImage: 'c1.jpg' } },
        { anime: { coverImage: null } },
        { anime: { coverImage: 'c2.jpg' } },
        { anime: { coverImage: 'c3.jpg' } },
        { anime: { coverImage: 'c4.jpg' } },
        { anime: { coverImage: 'c5.jpg' } },
      ],
    },
  ]);
  prisma.communityList.count.mockResolvedValueOnce(1);

  const res = await service.listPublic({
    q: 'shonen',
    tag: 'Acao',
    author: 'Alice',
    sort: 'populares',
  });

  expect(prisma.communityList.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        isPublic: true,
        tags: { has: 'acao' },
        owner: { is: { OR: [{ userName: 'alice' }, { id: 'Alice' }] } },
      }),
      orderBy: [{ likes: { _count: 'desc' } }, { id: 'asc' }],
    }),
  );
  expect(res.data[0].mosaicCovers).toEqual([
    'c1.jpg',
    'c2.jpg',
    'c3.jpg',
    'c4.jpg',
  ]);
  expect(res.meta.total).toBe(1);
});

it('supports idempotent likeList/unlikeList with transaction count', async () => {
  prisma.communityList.findUnique.mockResolvedValueOnce({
    ...list,
    isPublic: true,
  });
  prisma.communityListLike.count.mockResolvedValueOnce(3);
  await expect(service.likeList('visitor', 'test')).resolves.toEqual({
    liked: true,
    likesCount: 3,
  });

  prisma.communityList.findUnique.mockResolvedValueOnce({
    ...list,
    isPublic: true,
  });
  prisma.communityListLike.count.mockResolvedValueOnce(2);
  await expect(service.unlikeList('visitor', 'test')).resolves.toEqual({
    liked: false,
    likesCount: 2,
  });
});

it('supports idempotent saveList/unsaveList with transaction count', async () => {
  prisma.communityList.findUnique.mockResolvedValueOnce({
    ...list,
    isPublic: true,
  });
  prisma.communityListSave.count.mockResolvedValueOnce(4);
  await expect(service.saveList('visitor', 'test')).resolves.toEqual({
    saved: true,
    savesCount: 4,
  });

  prisma.communityList.findUnique.mockResolvedValueOnce({
    ...list,
    isPublic: true,
  });
  prisma.communityListSave.count.mockResolvedValueOnce(3);
  await expect(service.unsaveList('visitor', 'test')).resolves.toEqual({
    saved: false,
    savesCount: 3,
  });
});

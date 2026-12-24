import { CommunityListsController } from './community-lists.controller';
import { CommunityListsService } from './community-lists.service';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationService } from '@/notification/notification.service';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

const owner = { user: { id: 'u' } } as AuthenticatedRequest;
const guest = { ip: '127.0.0.1' } as AuthenticatedRequest;
const editor = { user: { id: 'e' } } as AuthenticatedRequest;
const row = {
  id: 'l',
  slug: 'neve',
  isPublic: true,
  ownerId: 'u',
  isCollaborative: true,
  views: 0,
  collaborators: [{ userId: 'e' }],
};
const reaction = () => ({
  findUnique: jest.fn(),
  create: jest.fn(),
  upsert: jest.fn().mockResolvedValue({}),
  delete: jest.fn(),
  deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  count: jest.fn().mockResolvedValue(1),
});
function setup() {
  const db: Record<string, any> = {
    communityList: {
      ...reaction(),
      findUnique: jest.fn().mockResolvedValue({ ...row }),
      findMany: jest.fn().mockResolvedValue([row]),
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn(),
    },
    communityListItem: {
      ...reaction(),
      findUnique: jest.fn().mockResolvedValue({ id: 'a', listId: 'l' }),
      findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
      aggregate: jest.fn().mockResolvedValue({ _max: { order: 2 } }),
      update: jest.fn(),
    },
    communityListCollaborator: {
      findMany: jest.fn().mockResolvedValue(row.collaborators),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    communityListLike: reaction(),
    communityListSave: reaction(),
    anime: { findUnique: jest.fn().mockResolvedValue({ id: 'anime' }) },
    user: {
      findFirst: jest.fn().mockResolvedValue({ id: 'u' }),
      findUnique: jest.fn().mockResolvedValue({ id: 'e' }),
    },
    $transaction: jest.fn((arg: unknown): unknown => {
      if (typeof arg === 'function') {
        return (arg as (tx: Record<string, any>) => unknown)(db);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
    $executeRaw: jest.fn(),
  };
  const notifications = { create: jest.fn().mockResolvedValue({}) };
  const api = new CommunityListsController(
    new CommunityListsService(
      db as unknown as PrismaService,
      notifications as unknown as NotificationService,
    ),
  );
  return { api, db, notifications };
}

it('normalizes metadata, handles collisions and reserves private settings for owners', async () => {
  const { api, db } = setup();
  db.communityList.findUnique
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(null);
  await api.create(owner, {
    title: ' Neve ',
    tags: [' Drama '],
    description: ' inverno ',
  });
  expect(db.communityList.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        title: 'Neve',
        slug: expect.stringMatching(/^neve-/),
        tags: ['drama'],
        ownerId: 'u',
        description: 'inverno',
      }),
    }),
  );
  await expect(api.create(owner, { title: '  ' })).rejects.toThrow(
    BadRequestException,
  );
  await api.update(owner, 'neve', {
    title: 'Nova',
    isPublic: false,
    isCollaborative: false,
    tags: [' Ação '],
    description: '',
  });
  expect(db.communityList.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        title: 'Nova',
        isPublic: false,
        tags: ['ação'],
        description: null,
        isCollaborative: false,
        collaborators: { deleteMany: {} },
      },
    }),
  );
  await expect(api.remove(editor, 'neve')).rejects.toThrow(ForbiddenException);
  expect(await api.remove(owner, 'neve')).toEqual({ ok: true });
});

it.each(['views', 'liked', 'saved', 'recent'])(
  'filters public results and paginates %s',
  async (sort) => {
    const { api, db } = setup();
    expect(
      (await api.list('2', '15', sort, 'neve', ' Drama ', 'MOVIE')).meta.page,
    ).toBe(2);
    expect(db.communityList.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 15,
        take: 15,
        where: expect.objectContaining({
          isPublic: true,
          tags: { has: 'drama' },
          items: { some: { anime: { format: 'MOVIE' } } },
        }),
      }),
    );
  },
);
it('includes private lists only for their owner and limits pagination', async () => {
  const { api, db } = setup();
  expect((await api.mine(owner, '1', '999')).meta.limit).toBe(50);
  expect((await api.byUser('winter', guest)).data).toHaveLength(1);
  expect(db.communityList.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { ownerId: 'u', isPublic: true } }),
  );
  await api.byUser('winter', owner, '1', '10');
  expect(db.communityList.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { ownerId: 'u' } }),
  );
  db.user.findFirst.mockResolvedValueOnce(null);
  await expect(api.byUser('unknown', guest)).rejects.toThrow(NotFoundException);
});
it('counts a viewer once per TTL and supports alternate order', async () => {
  const { api, db } = setup();
  await api.getBySlug('neve', guest, 'recent');
  await api.getBySlug('neve', guest, 'rating');
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
  expect((await api.getBySlug('neve', editor)).canEdit).toBe(true);
});
it('allows editors to change items, records authorship and updates parent', async () => {
  const { api, db } = setup();
  await api.addItem(editor, 'neve', { animeId: 'anime', note: ' texto ' });
  expect(db.communityListItem.create).toHaveBeenCalledWith({
    data: {
      animeId: 'anime',
      listId: 'l',
      order: 3,
      note: 'texto',
      addedById: 'e',
    },
  });
  await api.updateItem(editor, 'neve', 'a', { note: '', order: 1 });
  expect(db.communityListItem.update).toHaveBeenCalledWith({
    where: { id: 'a' },
    data: { note: null, order: 1 },
  });
  await api.reorder(editor, 'neve', { itemIds: ['b', 'a'] });
  expect(db.communityListItem.update).toHaveBeenCalledWith({
    where: { id: 'b' },
    data: { order: 0 },
  });
  await api.removeItem(editor, 'neve', 'a');
  expect(db.communityList.update).toHaveBeenCalledTimes(4);
  db.communityListItem.findUnique.mockResolvedValue({ listId: 'other' });
  await expect(api.removeItem(editor, 'neve', 'foreign')).rejects.toThrow(
    NotFoundException,
  );
  await expect(
    api.updateItem(editor, 'neve', 'foreign', { note: 'x' }),
  ).rejects.toThrow(NotFoundException);
  db.anime.findUnique.mockResolvedValue(null);
  await expect(
    api.addItem(editor, 'neve', { animeId: 'unknown' }),
  ).rejects.toThrow(BadRequestException);
});
it('requires owner and explicit collaboration to invite', async () => {
  const { api, db, notifications } = setup();
  await expect(
    api.addCollaborator(editor, 'neve', { userName: 'a' }),
  ).rejects.toThrow(ForbiddenException);
  await api.addCollaborator(owner, 'neve', { userName: 'user' });
  expect(notifications.create).toHaveBeenCalledWith(
    expect.objectContaining({
      userId: 'e',
      linkUrl: '/comunidade/listas/neve',
    }),
  );
  await api.removeCollaborator(owner, 'neve', 'e');
  expect(db.communityListCollaborator.deleteMany).toHaveBeenCalledWith({
    where: { listId: 'l', userId: 'e' },
  });
  db.communityList.findUnique.mockResolvedValueOnce({
    ...row,
    isCollaborative: false,
  });
  await expect(
    api.addCollaborator(owner, 'neve', { userName: 'user' }),
  ).rejects.toThrow(ForbiddenException);
});
it('toggles personal reactions without exposing private lists', async () => {
  const { api, db } = setup();
  expect(await api.toggleLike(editor, 'neve')).toEqual({
    liked: true,
    likesCount: 1,
  });
  expect(await api.toggleSave(editor, 'neve')).toEqual({
    saved: true,
    savesCount: 1,
  });
  db.communityListLike.findUnique.mockResolvedValue({ listId: 'l' });
  db.communityListSave.findUnique.mockResolvedValue({ listId: 'l' });
  db.communityListLike.count.mockResolvedValue(0);
  db.communityListSave.count.mockResolvedValue(0);
  expect(await api.toggleLike(editor, 'neve')).toEqual({
    liked: false,
    likesCount: 0,
  });
  expect(await api.toggleSave(editor, 'neve')).toEqual({
    saved: false,
    savesCount: 0,
  });
  db.communityList.findUnique.mockResolvedValue({
    ...row,
    isPublic: false,
    isCollaborative: false,
  });
  await expect(api.toggleLike(editor, 'neve')).rejects.toThrow(
    NotFoundException,
  );
  await expect(api.toggleSave(editor, 'neve')).rejects.toThrow(
    NotFoundException,
  );
});

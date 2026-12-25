import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AnimeClubsService } from '@/anime-clubs/anime-clubs.service';

describe('AnimeClubsService', () => {
  const tx = {
    animeClub: {
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    animeClubSession: { create: jest.fn() },
  };
  const prisma = {
    animeClub: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    communityList: { findUnique: jest.fn() },
    room: { delete: jest.fn() },
    animeClubDiscussionMessage: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const rooms = { createRoom: jest.fn() };
  const service = new AnimeClubsService(prisma as never, rooms as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(
      async (cb: (client: typeof tx) => unknown) => cb(tx),
    );
    prisma.room.delete.mockResolvedValue({});
  });

  it('lists active clubs linked to public lists', async () => {
    prisma.animeClub.findMany.mockResolvedValue([{ id: 'club-1' }]);
    await expect(service.list()).resolves.toEqual([{ id: 'club-1' }]);
    expect(prisma.animeClub.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { active: true, list: { isPublic: true } },
      }),
    );
  });

  it('throws when getting a missing club', async () => {
    prisma.animeClub.findFirst.mockResolvedValue(null);
    await expect(service.get('inexistente')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  describe('create', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    it('rejects past or invalid meeting date', async () => {
      await expect(
        service.create('u1', 'lista', 'anime', 'invalid-date'),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.create(
          'u1',
          'lista',
          'anime',
          new Date(Date.now() - 60_000).toISOString(),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects missing or private list, non-owner, missing anime, or existing club', async () => {
      prisma.communityList.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toBeInstanceOf(NotFoundException);

      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'other',
        items: [{ animeId: 'a1' }],
      });
      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toBeInstanceOf(ForbiddenException);

      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'u1',
        items: [],
      });
      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'u1',
        items: [{ animeId: 'a1' }],
      });
      prisma.animeClub.findUnique.mockResolvedValueOnce({ id: 'club-1' });
      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates club and first session inside transaction', async () => {
      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'u1',
        items: [{ animeId: 'a1' }],
      });
      prisma.animeClub.findUnique.mockResolvedValueOnce(null);
      rooms.createRoom.mockResolvedValueOnce({ id: 'room-1' });
      tx.animeClub.create.mockResolvedValueOnce({
        id: 'club-1',
        slug: 'clube-lista',
      });
      tx.animeClubSession.create.mockResolvedValueOnce({});
      prisma.animeClub.findFirst.mockResolvedValueOnce({
        id: 'club-1',
        slug: 'clube-lista',
      });

      const created = await service.create('u1', 'lista', 'anime', future);
      expect(created).toEqual({ id: 'club-1', slug: 'clube-lista' });
      expect(tx.animeClubSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            clubId: 'club-1',
            roomId: 'room-1',
            episodeNumber: 1,
          }),
        }),
      );
    });

    it('deletes the created room and maps P2002 to ConflictException', async () => {
      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'u1',
        items: [{ animeId: 'a1' }],
      });
      prisma.animeClub.findUnique.mockResolvedValueOnce(null);
      rooms.createRoom.mockResolvedValueOnce({ id: 'room-dup' });
      tx.animeClub.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-dup' },
      });
    });

    it('deletes the created room and rethrows unexpected errors', async () => {
      prisma.communityList.findUnique.mockResolvedValueOnce({
        id: 'l1',
        slug: 'lista',
        isPublic: true,
        ownerId: 'u1',
        items: [{ animeId: 'a1' }],
      });
      prisma.animeClub.findUnique.mockResolvedValueOnce(null);
      rooms.createRoom.mockResolvedValueOnce({ id: 'room-err' });
      tx.animeClub.create.mockRejectedValueOnce(new Error('db down'));

      await expect(
        service.create('u1', 'lista', 'anime', future),
      ).rejects.toThrow('db down');
      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-err' },
      });
    });
  });

  it('does not expose a future episode discussion', async () => {
    prisma.animeClub.findFirst.mockResolvedValue({
      id: 'club-1',
      sessions: [
        { episodeNumber: 4, scheduledAt: new Date(Date.now() + 60_000) },
      ],
    });
    await expect(service.discussion('clube-teste', 4)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.animeClubDiscussionMessage.findMany).not.toHaveBeenCalled();
  });

  it('keeps discussion queries scoped to the requested episode', async () => {
    prisma.animeClub.findFirst.mockResolvedValue({
      id: 'club-1',
      sessions: [
        { episodeNumber: 3, scheduledAt: new Date(Date.now() - 60_000) },
      ],
    });
    prisma.animeClubDiscussionMessage.findMany.mockResolvedValue([]);
    await service.discussion('clube-teste', 3);
    expect(prisma.animeClubDiscussionMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clubId: 'club-1', episodeNumber: 3 },
      }),
    );
  });

  describe('postDiscussion', () => {
    it('rejects future episode and blank message', async () => {
      prisma.animeClub.findFirst.mockResolvedValueOnce({
        id: 'club-1',
        sessions: [
          { episodeNumber: 2, scheduledAt: new Date(Date.now() + 60_000) },
        ],
      });
      await expect(
        service.postDiscussion('u1', 'clube-teste', 2, 'oi'),
      ).rejects.toBeInstanceOf(NotFoundException);

      prisma.animeClub.findFirst.mockResolvedValueOnce({
        id: 'club-1',
        sessions: [
          { episodeNumber: 1, scheduledAt: new Date(Date.now() - 60_000) },
        ],
      });
      await expect(
        service.postDiscussion('u1', 'clube-teste', 1, '   '),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('trims and persists discussion message', async () => {
      prisma.animeClub.findFirst.mockResolvedValueOnce({
        id: 'club-1',
        sessions: [
          { episodeNumber: 1, scheduledAt: new Date(Date.now() - 60_000) },
        ],
      });
      prisma.animeClubDiscussionMessage.create.mockResolvedValueOnce({
        id: 'm1',
        content: 'bom episódio',
      });
      await expect(
        service.postDiscussion('u1', 'clube-teste', 1, '  bom episódio  '),
      ).resolves.toEqual({ id: 'm1', content: 'bom episódio' });
    });
  });

  describe('createDueRooms', () => {
    const meetingAt = new Date('2026-12-25T20:00:00.000Z');
    const clubA = {
      id: 'club-a',
      ownerId: 'u1',
      animeSlug: 'anime-a',
      nextEpisodeNumber: 2,
      nextMeetingAt: meetingAt,
    };
    const clubB = {
      id: 'club-b',
      ownerId: 'u2',
      animeSlug: 'anime-b',
      nextEpisodeNumber: 5,
      nextMeetingAt: meetingAt,
    };

    it('creates room and session and returns count of created sessions', async () => {
      prisma.animeClub.findMany.mockResolvedValueOnce([clubA]);
      rooms.createRoom.mockResolvedValueOnce({ id: 'room-a' });
      tx.animeClub.updateMany.mockResolvedValueOnce({ count: 1 });
      tx.animeClubSession.create.mockResolvedValueOnce({});

      await expect(service.createDueRooms()).resolves.toBe(1);
      expect(prisma.room.delete).not.toHaveBeenCalled();
    });

    it('cleans up created room on session persistence failure and continues to next club', async () => {
      prisma.animeClub.findMany.mockResolvedValueOnce([clubA, clubB]);
      rooms.createRoom
        .mockResolvedValueOnce({ id: 'room-a' })
        .mockResolvedValueOnce({ id: 'room-b' });
      tx.animeClub.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 1 });
      tx.animeClubSession.create
        .mockRejectedValueOnce(new Error('db write error'))
        .mockResolvedValueOnce({});

      await expect(service.createDueRooms()).resolves.toBe(1);
      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-a' },
      });
      expect(prisma.room.delete).toHaveBeenCalledTimes(1);
    });

    it('handles concurrent execution (updateMany count = 0) without orphan room or stopping next club', async () => {
      prisma.animeClub.findMany.mockResolvedValueOnce([clubA, clubB]);
      rooms.createRoom
        .mockResolvedValueOnce({ id: 'room-a-race' })
        .mockResolvedValueOnce({ id: 'room-b' });
      tx.animeClub.updateMany
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 1 });
      tx.animeClubSession.create.mockResolvedValueOnce({});

      await expect(service.createDueRooms()).resolves.toBe(1);
      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-a-race' },
      });
      expect(tx.animeClubSession.create).toHaveBeenCalledTimes(1);
    });

    it('handles unique conflict (P2002) without orphan room or stopping next club', async () => {
      prisma.animeClub.findMany.mockResolvedValueOnce([clubA, clubB]);
      rooms.createRoom
        .mockResolvedValueOnce({ id: 'room-a-dup' })
        .mockResolvedValueOnce({ id: 'room-b' });
      tx.animeClub.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 1 });
      tx.animeClubSession.create
        .mockRejectedValueOnce(
          new Prisma.PrismaClientKnownRequestError('dup', {
            code: 'P2002',
            clientVersion: 'test',
          }),
        )
        .mockResolvedValueOnce({});

      await expect(service.createDueRooms()).resolves.toBe(1);
      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-a-dup' },
      });
    });

    it('isolates room creation failure for one club without aborting remaining clubs', async () => {
      prisma.animeClub.findMany.mockResolvedValueOnce([clubA, clubB]);
      rooms.createRoom
        .mockRejectedValueOnce(new Error('room service unavailable'))
        .mockResolvedValueOnce({ id: 'room-b' });
      tx.animeClub.updateMany.mockResolvedValueOnce({ count: 1 });
      tx.animeClubSession.create.mockResolvedValueOnce({});

      await expect(service.createDueRooms()).resolves.toBe(1);
      expect(prisma.room.delete).not.toHaveBeenCalled();
    });
  });
});

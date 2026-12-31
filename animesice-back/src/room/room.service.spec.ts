import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { RoomQueueItemStatus, RoomStatus } from '@prisma/client';
import { RoomService } from './room.service';
import { signInviteToken } from './room.utils';

function makePrisma() {
  const prisma: any = {
    anime: {
      findUnique: jest.fn(),
    },
    episode: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    room: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    roomVisit: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    roomQueueItem: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      delete: jest.fn(),
    },
    roomMessage: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
  };
  prisma.$transaction = jest.fn((fn: (tx: any) => Promise<unknown>) =>
    fn(prisma),
  );
  return prisma;
}

describe('RoomService', () => {
  let service: RoomService;
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(() => {
    prisma = makePrisma();
    service = new RoomService(prisma);
    jest.clearAllMocks();
  });

  describe('createRoom', () => {
    const dto = { animeSlug: 'solo', episodeNumber: 1 };

    it('cria sala com sucesso', async () => {
      process.env.ROOM_INVITE_SECRET = 'unit-test-invite-secret-32-chars!!';
      prisma.anime.findUnique.mockResolvedValue({
        id: 'a1',
        slug: 'solo',
        title: 'Solo',
      });
      prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
      prisma.room.create.mockResolvedValue({
        id: 'r1',
        slug: 'generated',
        creatorId: 'user-1',
        hostId: 'user-1',
        animeSlug: 'solo',
        episodeNumber: 1,
        maxParticipants: 20,
        expiresAt: new Date(),
        createdAt: new Date(),
      });

      const result = await service.createRoom('user-1', dto);
      expect(result.id).toBe('r1');
      expect(prisma.room.create).toHaveBeenCalled();
    });

    it('falha explicitamente quando segredo de convite ausente em sala privada', async () => {
      const prevInvite = process.env.ROOM_INVITE_SECRET;
      const prevJwt = process.env.JWT_ACCESS_SECRET;
      delete process.env.ROOM_INVITE_SECRET;
      delete process.env.JWT_ACCESS_SECRET;
      try {
        prisma.anime.findUnique.mockResolvedValue({
          id: 'a1',
          slug: 'solo',
          title: 'Solo',
        });
        prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
        await expect(
          service.createRoom('user-1', { ...dto, isPublic: false }),
        ).rejects.toThrow(InternalServerErrorException);
        expect(prisma.room.create).not.toHaveBeenCalled();
      } finally {
        if (prevInvite !== undefined)
          process.env.ROOM_INVITE_SECRET = prevInvite;
        if (prevJwt !== undefined) process.env.JWT_ACCESS_SECRET = prevJwt;
      }
    });

    it('rejeita agendamento no passado', async () => {
      prisma.anime.findUnique.mockResolvedValue({
        id: 'a1',
        slug: 'solo',
        title: 'Solo',
      });
      prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
      await expect(
        service.createRoom('user-1', {
          ...dto,
          scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('gera sala SCHEDULED com link de convite assinado quando privada', async () => {
      prisma.anime.findUnique.mockResolvedValue({
        id: 'a1',
        slug: 'solo',
        title: 'Solo',
      });
      prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
      const future = new Date(Date.now() + 3_600_000);
      prisma.room.create.mockResolvedValue({
        id: 'r1',
        slug: 'sched1',
        creatorId: 'user-1',
        hostId: 'user-1',
        isPublic: false,
        status: 'SCHEDULED',
        scheduledAt: future,
        inviteVersion: 1,
        inviteExpiresAt: new Date(future.getTime() + 86_400_000),
        animeSlug: 'solo',
        episodeNumber: 1,
        maxParticipants: 20,
        expiresAt: new Date(future.getTime() + 86_400_000),
        createdAt: new Date(),
      });

      process.env.ROOM_INVITE_SECRET = 'unit-test-invite-secret-32-chars!!';
      const result = await service.createRoom('user-1', {
        ...dto,
        isPublic: false,
        scheduledAt: future.toISOString(),
      });
      expect(result.status).toBe('SCHEDULED');
      expect(result.inviteToken).toBeTruthy();
      expect(result.inviteUrl).toContain('/sala/sched1?invite=');
    });

    it('usa maxParticipants informado no DTO', async () => {
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1' });
      prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
      prisma.room.create.mockResolvedValue({
        id: 'r1',
        slug: 'generated',
        maxParticipants: 30,
        createdAt: new Date(),
      });

      await service.createRoom('user-1', { ...dto, maxParticipants: 30 });
      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ maxParticipants: 30 }),
        }),
      );
    });

    it('lança NotFoundException quando anime não encontrado', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);
      await expect(service.createRoom('user-1', dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lança NotFoundException quando episódio não encontrado', async () => {
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1' });
      prisma.episode.findFirst.mockResolvedValue(null);
      await expect(service.createRoom('user-1', dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('tenta novamente em caso de slug colidente (P2002)', async () => {
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1' });
      prisma.episode.findFirst.mockResolvedValue({ id: 'e1' });
      const err = new Error('Unique constraint failed');
      (err as any).code = 'P2002';
      prisma.room.create.mockRejectedValueOnce(err).mockResolvedValueOnce({
        id: 'r2',
        slug: 'generated2',
        createdAt: new Date(),
      });

      const result = await service.createRoom('user-1', dto);
      expect(result.id).toBe('r2');
      expect(prisma.room.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('getRoomBySlug', () => {
    it('retorna sala válida', async () => {
      const future = new Date(Date.now() + 3600000);
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        slug: 'abc',
        expiresAt: future,
        lastActivityAt: new Date(),
        creatorId: 'u1',
      });
      const result = await service.getRoomBySlug('abc');
      expect(result.id).toBe('r1');
    });

    it('lança NotFoundException quando sala não existe', async () => {
      prisma.room.findUnique.mockResolvedValue(null);
      await expect(service.getRoomBySlug('none')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lança NotFoundException quando sala expirou', async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        slug: 'abc',
        expiresAt: new Date(Date.now() - 3600000),
        lastActivityAt: new Date(),
        creatorId: 'u1',
      });
      await expect(service.getRoomBySlug('abc')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('retorna sala expirada quando allowEnded é true', async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        slug: 'abc',
        status: RoomStatus.ENDED,
        endedAt: new Date(Date.now() - 3600000),
        expiresAt: new Date(Date.now() - 3600000),
        lastActivityAt: new Date(),
        creatorId: 'u1',
      });
      const result = await service.getRoomBySlug('abc', { allowEnded: true });
      expect(result.id).toBe('r1');
    });
  });

  describe('PR #17 review regressions', () => {
    const secret = 'unit-test-invite-secret-32-chars!!';
    const makeRoom = (overrides: Record<string, unknown> = {}) => ({
      id: 'r1',
      slug: 'room-1',
      creatorId: 'creator-1',
      hostId: 'creator-1',
      animeSlug: 'solo',
      episodeNumber: 2,
      status: RoomStatus.LIVE,
      isPublic: false,
      controlLocked: true,
      inviteVersion: 1,
      inviteExpiresAt: new Date(Date.now() + 3600_000),
      inviteRevokedAt: null,
      queue: [3],
      expiresAt: new Date(Date.now() + 3600_000),
      endedAt: null,
      scheduledAt: null,
      lastActivityAt: new Date(),
      ...overrides,
    });

    beforeEach(() => {
      process.env.ROOM_INVITE_SECRET = secret;
    });

    it('generateInvite falha explicitamente sem segredo de convite', async () => {
      const prevInvite = process.env.ROOM_INVITE_SECRET;
      const prevJwt = process.env.JWT_ACCESS_SECRET;
      delete process.env.ROOM_INVITE_SECRET;
      delete process.env.JWT_ACCESS_SECRET;
      try {
        prisma.room.findUnique.mockResolvedValue(makeRoom());
        await expect(
          service.generateInvite('creator-1', 'room-1', 12),
        ).rejects.toThrow(InternalServerErrorException);
        expect(prisma.room.update).not.toHaveBeenCalled();
      } finally {
        if (prevInvite !== undefined)
          process.env.ROOM_INVITE_SECRET = prevInvite;
        if (prevJwt !== undefined) process.env.JWT_ACCESS_SECRET = prevJwt;
      }
    });

    it('saveProgress bloqueia não convidado em sala privada (403) e permite com convite válido ou host', async () => {
      const room = makeRoom();
      prisma.room.findUnique.mockResolvedValue(room);
      await expect(
        service.saveProgress('guest-1', 'room-1', 2, 42),
      ).rejects.toThrow(ForbiddenException);

      const token = signInviteToken(
        {
          roomId: room.id,
          slug: room.slug,
          ver: room.inviteVersion,
          exp: Date.now() + 60_000,
        },
        secret,
      );
      prisma.roomVisit.upsert.mockResolvedValue({ progressSec: 42 });
      await service.saveProgress('guest-1', 'room-1', 2, 42, {
        inviteToken: token,
      });
      await service.saveProgress('creator-1', 'room-1', 2, 55);
      expect(prisma.roomVisit.upsert).toHaveBeenCalledTimes(2);
    });

    it('getRoomDetails só retoma progressSec quando RoomVisit.episodeNumber corresponde ao episódio atual', async () => {
      const room = makeRoom({ isPublic: true, episodeNumber: 3 });
      prisma.room.findUnique.mockResolvedValue(room);
      prisma.roomQueueItem.findMany.mockResolvedValue([]);
      prisma.roomVisit.findUnique.mockResolvedValueOnce({
        episodeNumber: 2,
        progressSec: 120,
        updatedAt: new Date(),
      });
      const mismatch = await service.getRoomDetails('room-1', 'u1');
      expect(mismatch.resume?.progressSec).toBe(0);

      prisma.roomVisit.findUnique.mockResolvedValueOnce({
        episodeNumber: 3,
        progressSec: 120,
        updatedAt: new Date(),
      });
      const match = await service.getRoomDetails('room-1', 'u1');
      expect(match.resume?.progressSec).toBe(120);
    });

    it('aplica autoridade de host após transferHost para acesso privado e delete', () => {
      const transferred = makeRoom({
        creatorId: 'old-creator',
        hostId: 'new-host',
      });
      expect(service.validateInviteAccess(transferred, 'old-creator')).toEqual({
        allowed: false,
        reason: 'missing',
      });
      expect(service.validateInviteAccess(transferred, 'new-host')).toEqual({
        allowed: true,
      });
    });

    it('deleteRoom nega creator anterior após transferHost e permite novo host', async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        creatorId: 'old-creator',
        hostId: 'new-host',
      });
      await expect(service.deleteRoom('old-creator', 'r1')).rejects.toThrow(
        ForbiddenException,
      );
      prisma.room.delete.mockResolvedValue({ id: 'r1' });
      await expect(service.deleteRoom('new-host', 'r1')).resolves.toEqual({
        id: 'r1',
      });
    });

    it('bloqueia mutações operacionais em sala ENDED', async () => {
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({ status: RoomStatus.ENDED, endedAt: new Date() }),
      );
      await expect(
        service.generateInvite('creator-1', 'room-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(service.revokeInvite('creator-1', 'room-1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.updateVisibility('creator-1', 'room-1', true),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.toggleLock('creator-1', 'room-1', false),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.transferHost('creator-1', 'room-1', 'u2'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.addQueueItem('creator-1', 'room-1', { episodeNumber: 4 }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.reorderQueue('creator-1', 'room-1', ['q1']),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.removeQueueItem('creator-1', 'room-1', 'q1'),
      ).rejects.toThrow(BadRequestException);
      await expect(service.advanceQueue('creator-1', 'room-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('removeQueueItem bloqueia remoção de item PLAYING', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.roomQueueItem.findUnique.mockResolvedValue({
        id: 'q-playing',
        roomId: 'r1',
        status: RoomQueueItemStatus.PLAYING,
      });
      await expect(
        service.removeQueueItem('creator-1', 'room-1', 'q-playing'),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.roomQueueItem.delete).not.toHaveBeenCalled();
    });

    it('addQueueItem, reorderQueue e advanceQueue executam em transação e sincronizam Room.queue', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.episode.findFirst.mockResolvedValue({ id: 'ep4' });
      prisma.roomQueueItem.findMany
        .mockResolvedValueOnce([
          {
            id: 'q0',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 2,
            position: 0,
            status: RoomQueueItemStatus.PLAYING,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'q0',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 2,
            position: 0,
            status: RoomQueueItemStatus.PLAYING,
          },
          {
            id: 'q1',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 4,
            position: 1,
            status: RoomQueueItemStatus.PENDING,
          },
        ]);
      prisma.roomQueueItem.create.mockResolvedValue({ id: 'q1' });
      prisma.room.update.mockResolvedValue({});

      const added = await service.addQueueItem('creator-1', 'room-1', {
        episodeNumber: 4,
      });
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(added.queue).toEqual([4]);

      prisma.roomQueueItem.findMany.mockResolvedValue([
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
        {
          id: 'q1',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 4,
          position: 1,
          status: RoomQueueItemStatus.PENDING,
        },
      ]);
      await service.reorderQueue('creator-1', 'room-1', ['q1', 'q0']);
      expect(prisma.roomQueueItem.update).toHaveBeenCalled();

      prisma.room.findUnique.mockResolvedValue(
        makeRoom({ controlLocked: false }),
      );
      const advanced = await service.advanceQueue('guest-1', 'room-1', {
        allowWhenUnlocked: true,
        reason: 'auto-next',
      });
      expect(advanced.advanced).toBe(true);
      expect(advanced.episodeNumber).toBe(4);
    });

    it('addQueueItem faz retry seguro em colisão P2002 de position', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.episode.findFirst.mockResolvedValue({ id: 'ep5' });
      const base = [
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
      ];
      const collision = new Error('Unique constraint failed');
      (collision as { code?: string }).code = 'P2002';

      prisma.roomQueueItem.findMany
        .mockResolvedValueOnce(base)
        .mockResolvedValueOnce([
          ...base,
          {
            id: 'q-other',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 4,
            position: 1,
            status: RoomQueueItemStatus.PENDING,
          },
        ])
        .mockResolvedValueOnce([
          ...base,
          {
            id: 'q-other',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 4,
            position: 1,
            status: RoomQueueItemStatus.PENDING,
          },
          {
            id: 'q-new',
            roomId: 'r1',
            animeSlug: 'solo',
            episodeNumber: 5,
            position: 2,
            status: RoomQueueItemStatus.PENDING,
          },
        ]);
      prisma.roomQueueItem.create
        .mockRejectedValueOnce(collision)
        .mockResolvedValueOnce({ id: 'q-new' });
      prisma.room.update.mockResolvedValue({});

      const result = await service.addQueueItem('creator-1', 'room-1', {
        episodeNumber: 5,
      });
      expect(prisma.roomQueueItem.create).toHaveBeenCalledTimes(2);
      expect(prisma.roomQueueItem.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ position: 2, episodeNumber: 5 }),
        }),
      );
      expect(result.queue).toEqual([4, 5]);
    });

    it('advanceQueue não avança em duplicidade quando claim concorrente retorna count 0', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.roomQueueItem.findMany.mockResolvedValue([
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
        {
          id: 'q1',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 4,
          position: 1,
          status: RoomQueueItemStatus.PENDING,
        },
      ]);
      prisma.roomQueueItem.updateMany.mockResolvedValueOnce({ count: 0 });

      const result = await service.advanceQueue('creator-1', 'room-1', {
        reason: 'auto-next',
      });
      expect(result.advanced).toBe(false);
      expect(prisma.room.update).not.toHaveBeenCalled();
    });

    it('cobre lobby, getUserHistory e promoteDueScheduledRooms', async () => {
      const now = Date.now();
      prisma.room.findMany.mockResolvedValueOnce([
        {
          id: 'r1',
          slug: 'pub',
          creatorId: 'u1',
          hostId: 'u1',
          animeSlug: 'solo',
          episodeNumber: 1,
          scheduledAt: null,
          endedAt: null,
          status: RoomStatus.LIVE,
          isPublic: true,
          controlLocked: true,
          maxParticipants: 20,
          queue: [2],
        },
        {
          id: 'r2',
          slug: 'sched-past',
          creatorId: 'u2',
          hostId: null,
          animeSlug: 'solo',
          episodeNumber: 1,
          scheduledAt: new Date(now - 60_000),
          endedAt: null,
          status: RoomStatus.SCHEDULED,
          isPublic: true,
          controlLocked: true,
          maxParticipants: 20,
          queue: [],
        },
      ]);
      prisma.roomVisit.findMany.mockResolvedValueOnce([
        {
          episodeNumber: 2,
          progressSec: 90,
          updatedAt: new Date(now),
          room: {
            id: 'r1',
            slug: 'pub',
            creatorId: 'u1',
            hostId: 'u1',
            animeSlug: 'solo',
            episodeNumber: 1,
            scheduledAt: new Date(now + 60_000),
            endedAt: null,
            status: RoomStatus.SCHEDULED,
            isPublic: true,
            controlLocked: true,
            maxParticipants: 20,
            expiresAt: new Date(now + 3600_000),
            queue: [2, 3],
          },
        },
      ]);

      const lobbyRes = await service.lobby('u1');
      expect(lobbyRes.rooms).toHaveLength(2);
      expect(lobbyRes.rooms[1]!.status).toBe(RoomStatus.LIVE);
      expect(lobbyRes.recent).toHaveLength(1);
      expect(lobbyRes.recent[0]!.isHost).toBe(true);

      prisma.room.findMany.mockResolvedValueOnce([]);
      await service.lobby(undefined, '  solo-leveling  ');
      expect(prisma.room.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            isPublic: true,
            animeSlug: 'solo-leveling',
          }),
        }),
      );

      prisma.room.findMany.mockResolvedValueOnce([]);
      await service.lobby(undefined, '   ');
      const lastCallWhere =
        prisma.room.findMany.mock.calls.at(-1)?.[0]?.where ?? {};
      expect(lastCallWhere.isPublic).toBe(true);
      expect(lastCallWhere.animeSlug).toBeUndefined();

      prisma.room.findMany.mockResolvedValueOnce([]);
      await service.lobby(undefined, ['a', 'b'] as unknown as string);
      const repeatedParamWhere =
        prisma.room.findMany.mock.calls.at(-1)?.[0]?.where ?? {};
      expect(repeatedParamWhere.isPublic).toBe(true);
      expect(repeatedParamWhere.animeSlug).toBeUndefined();

      prisma.room.findMany.mockResolvedValueOnce([]);
      const emptyPromoted = await service.promoteDueScheduledRooms();
      expect(emptyPromoted).toEqual([]);

      prisma.room.findMany.mockResolvedValueOnce([{ id: 'r2', slug: 's2' }]);
      prisma.room.updateMany.mockResolvedValueOnce({ count: 1 });
      const promoted = await service.promoteDueScheduledRooms();
      expect(promoted).toHaveLength(1);
      expect(promoted[0]!.status).toBe(RoomStatus.LIVE);
    });

    it('cobre updateSchedule, startRoom, endRoom, toggleLock, transferHost, generateInvite e revokeInvite', async () => {
      const room = makeRoom({ status: RoomStatus.SCHEDULED });
      prisma.room.findUnique.mockResolvedValue(room);
      prisma.room.update.mockResolvedValue({
        ...room,
        status: RoomStatus.LIVE,
        controlLocked: false,
      });

      const sched = await service.updateSchedule('creator-1', 'room-1', {
        startNow: true,
        isPublic: true,
      });
      expect(sched.room.status).toBe(RoomStatus.LIVE);

      const started = await service.startRoom('creator-1', 'room-1');
      expect(started.status).toBe(RoomStatus.LIVE);

      const ended = await service.endRoom('creator-1', 'room-1');
      expect(ended.endedAt).toBeTruthy();

      const locked = await service.toggleLock('creator-1', 'room-1', false);
      expect(locked.controlLocked).toBe(false);

      await expect(
        service.transferHost('creator-1', 'room-1', 'creator-1'),
      ).rejects.toThrow(BadRequestException);
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.transferHost('creator-1', 'room-1', 'missing'),
      ).rejects.toThrow(NotFoundException);
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'u2',
        name: 'Bob',
        userName: 'bob',
        avatar: null,
      });
      const transferred = await service.transferHost(
        'creator-1',
        'room-1',
        'u2',
      );
      expect(transferred.newHostId).toBe('u2');

      const invite = await service.generateInvite('creator-1', 'room-1', 12);
      expect(invite.token).toBeTruthy();
      const revoked = await service.revokeInvite('creator-1', 'room-1');
      expect(revoked.revoked).toBe(true);
      const vis = await service.updateVisibility('creator-1', 'room-1', true);
      expect(vis).toBeTruthy();
    });

    it('cobre assertCanAccessRoom para missing, expired e invalid', () => {
      const room = makeRoom({ isPublic: false });
      expect(() => service.assertCanAccessRoom(room, 'guest')).toThrow(
        ForbiddenException,
      );
      expect(() =>
        service.assertCanAccessRoom(room, 'guest', 'bad-token'),
      ).toThrow(ForbiddenException);
      const expiredTok = signInviteToken(
        {
          roomId: room.id,
          slug: room.slug,
          ver: room.inviteVersion,
          exp: Date.now() - 10_000,
        },
        secret,
      );
      expect(() =>
        service.assertCanAccessRoom(room, 'guest', expiredTok),
      ).toThrow(ForbiddenException);
    });

    it('cobre caminhos de erro de fila e updateSchedule com data futura/inválida', async () => {
      const room = makeRoom();
      prisma.room.findUnique.mockResolvedValue(room);
      prisma.room.update.mockResolvedValue({
        ...room,
        status: RoomStatus.SCHEDULED,
      });

      await expect(
        service.updateSchedule('creator-1', 'room-1', {
          scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);

      const futureIso = new Date(Date.now() + 7_200_000).toISOString();
      const rescheduled = await service.updateSchedule('creator-1', 'room-1', {
        scheduledAt: futureIso,
      });
      expect(rescheduled.room.status).toBe(RoomStatus.SCHEDULED);

      prisma.episode.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.addQueueItem('creator-1', 'room-1', { episodeNumber: 99 }),
      ).rejects.toThrow(NotFoundException);

      prisma.episode.findFirst.mockResolvedValueOnce({ id: 'ep2' });
      prisma.roomQueueItem.findMany.mockResolvedValueOnce([
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
      ]);
      await expect(
        service.addQueueItem('creator-1', 'room-1', { episodeNumber: 2 }),
      ).rejects.toThrow(BadRequestException);

      prisma.roomQueueItem.findMany.mockResolvedValueOnce([
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
      ]);
      await expect(
        service.reorderQueue('creator-1', 'room-1', ['invalid-id']),
      ).rejects.toThrow(BadRequestException);

      prisma.roomQueueItem.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.removeQueueItem('creator-1', 'room-1', 'missing'),
      ).rejects.toThrow(NotFoundException);

      prisma.roomQueueItem.findUnique.mockResolvedValueOnce({
        id: 'q1',
        roomId: 'r1',
        status: RoomQueueItemStatus.PENDING,
      });
      prisma.roomQueueItem.delete.mockResolvedValueOnce({ id: 'q1' });
      prisma.roomQueueItem.findMany.mockResolvedValueOnce([]);
      const removed = await service.removeQueueItem(
        'creator-1',
        'room-1',
        'q1',
      );
      expect(removed.reason).toBe('remove');

      prisma.roomQueueItem.findMany.mockResolvedValueOnce([
        {
          id: 'q0',
          roomId: 'r1',
          animeSlug: 'solo',
          episodeNumber: 2,
          position: 0,
          status: RoomQueueItemStatus.PLAYING,
        },
      ]);
      const notAdvanced = await service.advanceQueue('creator-1', 'room-1');
      expect(notAdvanced.advanced).toBe(false);
    });
  });

  describe('getMessages', () => {
    it('retorna mensagens com user info', async () => {
      prisma.roomMessage.findMany.mockResolvedValue([
        { content: 'hi', user: { id: 'u1', name: 'X' } },
      ]);
      const result = await service.getMessages('r1');
      expect(result).toHaveLength(1);
      expect(prisma.roomMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 50 }),
      );
    });

    it('clampa limit entre 1 e 100', async () => {
      prisma.roomMessage.findMany.mockResolvedValue([]);
      await service.getMessages('r1', 0);
      expect(prisma.roomMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 1 }),
      );
      await service.getMessages('r1', 999);
      expect(prisma.roomMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 }),
      );
    });
  });

  describe('createMessage', () => {
    it('cria mensagem com sucesso', async () => {
      const future = new Date(Date.now() + 3600000);
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        expiresAt: future,
      });
      prisma.roomMessage.create.mockResolvedValue({
        id: 'm1',
        content: 'hello',
        user: { id: 'u1', name: 'X' },
      });

      const result = await service.createMessage('r1', 'u1', 'hello');
      expect(result!.content).toBe('hello');
    });

    it('retorna null quando conteúdo é vazio após trim', async () => {
      const result = await service.createMessage('r1', 'u1', '   ');
      expect(result).toBeNull();
    });

    it('lança BadRequestException quando sala não existe ou expirou', async () => {
      prisma.room.findUnique.mockResolvedValue(null);
      await expect(service.createMessage('none', 'u1', 'hi')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('trunca conteúdo para 500 chars', async () => {
      const future = new Date(Date.now() + 3600000);
      prisma.room.findUnique.mockResolvedValue({ id: 'r1', expiresAt: future });
      prisma.roomMessage.create.mockResolvedValue({ id: 'm1' });

      await service.createMessage('r1', 'u1', 'x'.repeat(600));
      expect(prisma.roomMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ content: 'x'.repeat(500) }),
        }),
      );
    });
  });

  describe('touchActivity', () => {
    it('atualiza lastActivityAt quando stale', async () => {
      prisma.room.updateMany.mockResolvedValue({ count: 1 });
      await service.touchActivity('r1');
      expect(prisma.room.updateMany).toHaveBeenCalled();
    });
  });

  describe('getParticipantCount', () => {
    it('retorna contagem de participantes únicos', async () => {
      prisma.roomMessage.findMany.mockResolvedValue([
        { userId: 'u1' },
        { userId: 'u2' },
      ]);
      const count = await service.getParticipantCount('r1');
      expect(count).toBe(2);
    });
  });

  describe('deleteRoom', () => {
    it('deleta sala com sucesso', async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        creatorId: 'user-1',
      });
      prisma.room.delete.mockResolvedValue({ id: 'r1' });
      const result = await service.deleteRoom('user-1', 'r1');
      expect(result.id).toBe('r1');
    });

    it('lança NotFoundException quando sala não existe', async () => {
      prisma.room.findUnique.mockResolvedValue(null);
      await expect(service.deleteRoom('user-1', 'none')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lança ForbiddenException quando não é o criador', async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: 'r1',
        creatorId: 'other-user',
      });
      await expect(service.deleteRoom('user-1', 'r1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('invite validation & host checks', () => {
    const secret = 'unit-test-invite-secret-32-chars!!';
    beforeEach(() => {
      process.env.ROOM_INVITE_SECRET = secret;
    });

    it('permite host e rejeita convidado sem convite, com convite expirado ou revogado', () => {
      const room = {
        id: 'r1',
        slug: 'priv',
        creatorId: 'host-1',
        hostId: 'host-1',
        isPublic: false,
        inviteVersion: 2,
        inviteExpiresAt: new Date(Date.now() + 60_000),
        inviteRevokedAt: null,
      };
      expect(service.validateInviteAccess(room, 'host-1').allowed).toBe(true);
      expect(service.validateInviteAccess(room, 'guest-1')).toEqual({
        allowed: false,
        reason: 'missing',
      });
      const oldVersionToken = signInviteToken(
        {
          roomId: 'r1',
          slug: 'priv',
          ver: 1,
          exp: Date.now() + 60_000,
        },
        secret,
      );
      expect(
        service.validateInviteAccess(room, 'guest-1', oldVersionToken),
      ).toEqual({
        allowed: false,
        reason: 'invalid',
      });
      const expiredToken = signInviteToken(
        {
          roomId: 'r1',
          slug: 'priv',
          ver: 2,
          exp: Date.now() - 10_000,
        },
        secret,
      );
      expect(
        service.validateInviteAccess(room, 'guest-1', expiredToken),
      ).toEqual({
        allowed: false,
        reason: 'expired',
      });
      const validToken = signInviteToken(
        {
          roomId: 'r1',
          slug: 'priv',
          ver: 2,
          exp: Date.now() + 60_000,
        },
        secret,
      );
      expect(service.validateInviteAccess(room, 'guest-1', validToken)).toEqual(
        { allowed: true },
      );
    });

    it('assertHost rejeita não-host', () => {
      expect(() =>
        service.assertHost({ creatorId: 'c1', hostId: 'h2' }, 'c1'),
      ).toThrow(ForbiddenException);
      expect(() =>
        service.assertHost({ creatorId: 'c1', hostId: 'h2' }, 'h2'),
      ).not.toThrow();
    });
  });

  describe('cleanupExpiredRooms', () => {
    it('retorna contagem de salas deletadas', async () => {
      prisma.room.deleteMany.mockResolvedValue({ count: 3 });
      const count = await service.cleanupExpiredRooms();
      expect(count).toBe(3);
      expect(prisma.room.deleteMany).toHaveBeenCalled();
    });
  });

  describe('VIP author presence', () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000);
    const pastDate = new Date(Date.now() - 86_400_000);

    it('getMessages seleciona PUBLIC_VIP_USER_SELECT, serializa VIP e preserva user null', async () => {
      prisma.roomMessage.findMany.mockResolvedValue([
        {
          id: 'm1',
          content: 'oi',
          user: {
            id: 'u1',
            name: 'Ana',
            userName: 'ana',
            avatar: null,
            vipTier: 'PLUS',
            vipExpiresAt: futureDate,
            vipAccumulatedDays: 90,
            vipNameStyle: 'aurora',
            vipAvatarFrame: 'crystal',
          },
        },
        {
          id: 'm2',
          content: 'fantasma',
          user: null,
        },
      ]);

      const result = await service.getMessages('r1');

      expect(prisma.roomMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: {
            user: {
              select: expect.objectContaining({
                vipTier: true,
                vipExpiresAt: true,
                vipAccumulatedDays: true,
                vipNameStyle: true,
                vipAvatarFrame: true,
              }),
            },
          },
        }),
      );
      expect(result[0]!.user).toEqual({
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
      expect(result[0]!.user).not.toHaveProperty('vipExpiresAt');
      expect(result[0]!.user).not.toHaveProperty('vipAccumulatedDays');
      expect(result[1]!.user).toBeNull();
    });

    it('createMessage serializa VIP ativo e expirado sem vazar vipExpiresAt/vipAccumulatedDays', async () => {
      const future = new Date(Date.now() + 3600000);
      prisma.room.findUnique.mockResolvedValue({ id: 'r1', expiresAt: future });
      prisma.roomMessage.create.mockResolvedValueOnce({
        id: 'm1',
        content: 'hello',
        user: {
          id: 'u1',
          name: 'Ana',
          userName: 'ana',
          avatar: null,
          vipTier: 'PRO',
          vipExpiresAt: futureDate,
          vipAccumulatedDays: 150,
          vipNameStyle: 'prism',
          vipAvatarFrame: 'gold-ring',
        },
      });

      const active = await service.createMessage('r1', 'u1', 'hello');
      expect(active!.user).toEqual({
        id: 'u1',
        name: 'Ana',
        userName: 'ana',
        avatar: null,
        isVip: true,
        vipTier: 'PRO',
        vipMonths: 5,
        vipNameStyle: 'prism',
        vipAvatarFrame: 'gold-ring',
      });
      expect(active!.user).not.toHaveProperty('vipExpiresAt');
      expect(active!.user).not.toHaveProperty('vipAccumulatedDays');

      prisma.roomMessage.create.mockResolvedValueOnce({
        id: 'm2',
        content: 'bye',
        user: {
          id: 'u2',
          name: 'Ex',
          userName: 'ex',
          avatar: null,
          vipTier: 'PLUS',
          vipExpiresAt: pastDate,
          vipAccumulatedDays: 60,
          vipNameStyle: 'aurora',
          vipAvatarFrame: 'crystal',
        },
      });

      const expired = await service.createMessage('r1', 'u2', 'bye');
      expect(expired!.user).toEqual({
        id: 'u2',
        name: 'Ex',
        userName: 'ex',
        avatar: null,
        isVip: false,
        vipTier: null,
        vipMonths: 2,
        vipNameStyle: null,
        vipAvatarFrame: null,
      });
      expect(expired!.user).not.toHaveProperty('vipExpiresAt');
      expect(expired!.user).not.toHaveProperty('vipAccumulatedDays');
    });
  });
});

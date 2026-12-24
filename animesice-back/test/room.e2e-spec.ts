import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { RoomQueueItemStatus, RoomStatus } from '@prisma/client';
import { RoomService } from '@/room/room.service';
import { signInviteToken } from '@/room/room.utils';
import { getPrismaService } from './setup/e2e.setup';

describe('Watch2Gether rooms (e2e)', () => {
  const secret = 'e2e-room-invite-secret-32-chars-ok';

  beforeAll(() => {
    process.env.ROOM_INVITE_SECRET = secret;
  });

  async function seedFixtures() {
    const prisma = getPrismaService();
    const suffix = crypto.randomUUID().slice(0, 8);
    const host = await prisma.user.create({
      data: {
        email: `w2g-host-${suffix}@test.local`,
        password: 'hashed-password',
        name: 'Host User',
        userName: `host_${suffix}`,
        isVerified: true,
      },
    });
    const guest = await prisma.user.create({
      data: {
        email: `w2g-guest-${suffix}@test.local`,
        password: 'hashed-password',
        name: 'Guest User',
        userName: `guest_${suffix}`,
        isVerified: true,
      },
    });
    const anime = await prisma.anime.create({
      data: {
        slug: `w2g-anime-${suffix}`,
        title: `W2G Test Anime ${suffix}`,
        synopsis: 'Sinopse teste',
        status: 'LANCAMENTO',
        audio: 'LEGENDADO',
        published: true,
      },
    });
    await prisma.episode.createMany({
      data: [1, 2, 3].map((number) => ({
        animeId: anime.id,
        season: 1,
        number,
        title: `Episódio ${number}`,
      })),
    });

    return {
      prisma,
      host,
      guest,
      anime,
      cleanup: async () => {
        await prisma.room.deleteMany({ where: { creatorId: host.id } });
        await prisma.anime.delete({ where: { id: anime.id } });
        await prisma.user.deleteMany({
          where: { id: { in: [host.id, guest.id] } },
        });
      },
    };
  }

  it('valida agendamento futuro, promove SCHEDULED -> LIVE e controla convites expirados/revogados', async () => {
    const { prisma, host, guest, anime, cleanup } = await seedFixtures();
    const service = new RoomService(prisma);

    try {
      await expect(
        service.createRoom(host.id, {
          animeSlug: anime.slug,
          episodeNumber: 1,
          scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);

      const future = new Date(Date.now() + 3_600_000);
      const room = await service.createRoom(host.id, {
        animeSlug: anime.slug,
        episodeNumber: 1,
        isPublic: false,
        scheduledAt: future.toISOString(),
        initialQueue: [2, 3],
      });

      expect(room.status).toBe(RoomStatus.SCHEDULED);
      expect(room.inviteToken).toBeTruthy();

      // Convidado sem token é bloqueado
      await expect(service.getRoomDetails(room.slug, guest.id)).rejects.toThrow(
        ForbiddenException,
      );

      // Convidado com token válido acessa
      const details = await service.getRoomDetails(
        room.slug,
        guest.id,
        room.inviteToken!,
      );
      expect(details.queueItems).toHaveLength(3);
      expect(details.queueItems[0]?.status).toBe(RoomQueueItemStatus.PLAYING);

      // Token expirado é rejeitado
      const expiredToken = signInviteToken(
        {
          roomId: room.id,
          slug: room.slug,
          ver: room.inviteVersion,
          exp: Date.now() - 5_000,
        },
        secret,
      );
      await expect(
        service.getRoomDetails(room.slug, guest.id, expiredToken),
      ).rejects.toThrow(ForbiddenException);

      // Revogação invalida token anterior
      await service.revokeInvite(host.id, room.slug);
      await expect(
        service.getRoomDetails(room.slug, guest.id, room.inviteToken!),
      ).rejects.toThrow(ForbiddenException);

      // Não-host não pode gerar convite nem iniciar sala
      await expect(service.generateInvite(guest.id, room.slug)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.startRoom(guest.id, room.slug)).rejects.toThrow(
        ForbiddenException,
      );

      // Simula chegada da data agendada e promoção automática -> LIVE
      await prisma.room.update({
        where: { id: room.id },
        data: { scheduledAt: new Date(Date.now() - 1_000) },
      });
      const promoted = await service.promoteDueScheduledRooms();
      expect(promoted).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            roomId: room.id,
            previousStatus: RoomStatus.SCHEDULED,
            status: RoomStatus.LIVE,
          }),
        ]),
      );
    } finally {
      await cleanup();
    }
  });

  it('persiste fila, reordena, avança automaticamente, transfere host e salva histórico "continuar com a sala"', async () => {
    const { prisma, host, guest, anime, cleanup } = await seedFixtures();
    const service = new RoomService(prisma);

    try {
      const room = await service.createRoom(host.id, {
        animeSlug: anime.slug,
        episodeNumber: 1,
        isPublic: true,
        initialQueue: [2, 3],
      });

      const initialItems = await service.getQueueItems(room.id);
      expect(initialItems.map((i) => i.episodeNumber)).toEqual([1, 2, 3]);

      // Não-host não pode reordenar nem avançar
      await expect(
        service.reorderQueue(guest.id, room.slug, [
          initialItems[0]!.id,
          initialItems[2]!.id,
          initialItems[1]!.id,
        ]),
      ).rejects.toThrow(ForbiddenException);
      await expect(service.advanceQueue(guest.id, room.slug)).rejects.toThrow(
        ForbiddenException,
      );

      // Host reordena colocando EP 3 antes do EP 2
      const reordered = await service.reorderQueue(host.id, room.slug, [
        initialItems[0]!.id,
        initialItems[2]!.id,
        initialItems[1]!.id,
      ]);
      expect(reordered.queueItems.map((i) => i.episodeNumber)).toEqual([
        1, 3, 2,
      ]);

      // Transição automática da fila para EP 3
      const next = await service.advanceQueue(host.id, room.slug, {
        reason: 'auto-next',
      });
      expect(next.advanced).toBe(true);
      expect(next.episodeNumber).toBe(3);
      expect(next.queueItems[0]?.status).toBe(RoomQueueItemStatus.WATCHED);
      expect(next.queueItems[1]?.status).toBe(RoomQueueItemStatus.PLAYING);

      // Salva progresso do convidado e encerra sala
      await service.saveProgress(guest.id, room.slug, 3, 412);
      await service.endRoom(host.id, room.slug);

      const history = await service.getUserHistory(guest.id);
      const entry = history.find((h) => h.id === room.id);
      expect(entry).toBeDefined();
      expect(entry?.episodeNumber).toBe(3);
      expect(entry?.progressSec).toBe(412);
      expect(entry?.status).toBe(RoomStatus.ENDED);

      // Transferência de host em nova sala ativa
      const room2 = await service.createRoom(host.id, {
        animeSlug: anime.slug,
        episodeNumber: 1,
        isPublic: true,
      });
      await service.transferHost(host.id, room2.slug, guest.id);
      await expect(
        service.toggleLock(host.id, room2.slug, false),
      ).rejects.toThrow(ForbiddenException);
      const unlocked = await service.toggleLock(guest.id, room2.slug, false);
      expect(unlocked.controlLocked).toBe(false);
    } finally {
      await cleanup();
    }
  });
});

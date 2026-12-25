import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { RoomService } from '@/room/room.service';
import type { CreateRoomDto } from '@/room/dto/create-room.dto';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AnimeClubsService {
  private readonly logger = new Logger(AnimeClubsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rooms: RoomService,
  ) {}

  async list() {
    return this.prisma.animeClub.findMany({
      where: { active: true, list: { isPublic: true } },
      include: {
        list: {
          select: {
            slug: true,
            title: true,
            description: true,
            _count: { select: { items: true } },
          },
        },
        sessions: {
          orderBy: { episodeNumber: 'desc' },
          take: 1,
          include: { room: { select: { slug: true, status: true } } },
        },
      },
      orderBy: { nextMeetingAt: 'asc' },
    });
  }

  async get(slug: string) {
    const club = await this.prisma.animeClub.findFirst({
      where: { slug, active: true, list: { isPublic: true } },
      include: {
        list: {
          select: {
            slug: true,
            title: true,
            description: true,
            _count: { select: { items: true } },
          },
        },
        sessions: {
          orderBy: { episodeNumber: 'desc' },
          include: { room: { select: { slug: true, status: true } } },
        },
      },
    });
    if (!club) throw new NotFoundException('Clube não encontrado.');
    return club;
  }

  async create(
    ownerId: string,
    listSlug: string,
    animeSlug: string,
    firstMeetingAt: string,
  ) {
    const meetingAt = new Date(firstMeetingAt);
    if (!Number.isFinite(meetingAt.getTime()) || meetingAt <= new Date()) {
      throw new BadRequestException(
        'A primeira reunião precisa estar no futuro.',
      );
    }
    const list = await this.prisma.communityList.findUnique({
      where: { slug: listSlug },
      include: {
        items: {
          where: { anime: { slug: animeSlug } },
          select: { animeId: true },
        },
      },
    });
    if (!list || !list.isPublic)
      throw new NotFoundException('Lista pública não encontrada.');
    if (list.ownerId !== ownerId)
      throw new ForbiddenException('Só o dono da Lista pode criar um Clube.');
    if (!list.items.length)
      throw new BadRequestException(
        'O anime precisa fazer parte da Lista vinculada.',
      );
    if (
      await this.prisma.animeClub.findUnique({
        where: { listId: list.id },
        select: { id: true },
      })
    ) {
      throw new ConflictException('Esta Lista já está vinculada a um Clube.');
    }

    const room = await this.rooms.createRoom(ownerId, {
      animeSlug,
      episodeNumber: 1,
      isPublic: true,
      scheduledAt: meetingAt.toISOString(),
    } satisfies CreateRoomDto);
    try {
      const club = await this.prisma.$transaction(async (tx) => {
        const created = await tx.animeClub.create({
          data: {
            slug: `clube-${list.slug}`,
            listId: list.id,
            ownerId,
            animeSlug,
            nextEpisodeNumber: 2,
            nextMeetingAt: new Date(meetingAt.getTime() + WEEK_MS),
          },
        });
        await tx.animeClubSession.create({
          data: {
            clubId: created.id,
            roomId: room.id,
            episodeNumber: 1,
            scheduledAt: meetingAt,
          },
        });
        return created;
      });
      return this.get(club.slug);
    } catch (error) {
      await this.prisma.room.delete({ where: { id: room.id } });
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Esta Lista já está vinculada a um Clube.');
      }
      throw error;
    }
  }

  async discussion(slug: string, episodeNumber: number) {
    const club = await this.get(slug);
    const session = club.sessions.find(
      (item) => item.episodeNumber === episodeNumber,
    );
    if (!session || session.scheduledAt > new Date()) {
      throw new NotFoundException(
        'A discussão deste episódio ainda não está disponível.',
      );
    }
    return this.prisma.animeClubDiscussionMessage.findMany({
      where: { clubId: club.id, episodeNumber },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
      },
    });
  }

  async postDiscussion(
    userId: string,
    slug: string,
    episodeNumber: number,
    content: string,
  ) {
    const club = await this.get(slug);
    const session = club.sessions.find(
      (item) => item.episodeNumber === episodeNumber,
    );
    if (!session || session.scheduledAt > new Date()) {
      throw new NotFoundException(
        'A discussão deste episódio ainda não está disponível.',
      );
    }
    const trimmed = content.trim();
    if (!trimmed)
      throw new BadRequestException('A mensagem não pode ficar vazia.');
    const message = await this.prisma.animeClubDiscussionMessage.create({
      data: { clubId: club.id, episodeNumber, userId, content: trimmed },
      include: {
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
      },
    });
    return message;
  }

  async createDueRooms() {
    const due = await this.prisma.animeClub.findMany({
      where: {
        active: true,
        nextMeetingAt: { lte: new Date(Date.now() + WEEK_MS) },
      },
      take: 25,
      orderBy: { nextMeetingAt: 'asc' },
    });
    let created = 0;
    for (const club of due) {
      const scheduledAt = club.nextMeetingAt;
      let room: { id: string } | null = null;
      try {
        room = await this.rooms.createRoom(club.ownerId, {
          animeSlug: club.animeSlug,
          episodeNumber: club.nextEpisodeNumber,
          isPublic: true,
          scheduledAt: scheduledAt.toISOString(),
        } satisfies CreateRoomDto);
        const createdRoom = room;
        await this.prisma.$transaction(async (tx) => {
          const updated = await tx.animeClub.updateMany({
            where: {
              id: club.id,
              nextEpisodeNumber: club.nextEpisodeNumber,
              nextMeetingAt: scheduledAt,
            },
            data: {
              nextEpisodeNumber: { increment: 1 },
              nextMeetingAt: new Date(scheduledAt.getTime() + WEEK_MS),
            },
          });
          if (updated.count === 0) {
            throw new ConflictException(
              'Sessão do clube já criada por outra execução.',
            );
          }
          await tx.animeClubSession.create({
            data: {
              clubId: club.id,
              roomId: createdRoom.id,
              episodeNumber: club.nextEpisodeNumber,
              scheduledAt,
            },
          });
        });
        created += 1;
      } catch (error) {
        if (room) {
          await this.prisma.room
            .delete({ where: { id: room.id } })
            .catch(() => undefined);
        }
        const isRaceConflict =
          error instanceof ConflictException ||
          (error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002');
        if (isRaceConflict) {
          this.logger.warn(
            `Sessão concorrente ignorada para o clube ${club.id} (ep ${club.nextEpisodeNumber}).`,
          );
          continue;
        }
        this.logger.error(
          `Falha ao criar sala agendada para o clube ${club.id} (ep ${club.nextEpisodeNumber}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    return created;
  }
}

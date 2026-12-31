import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, RoomQueueItemStatus, RoomStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import {
  DEFAULT_INVITE_TTL_HOURS,
  MAX_INVITE_TTL_HOURS,
  buildInviteUrl,
  generateRoomSlug,
  signInviteToken,
  verifyInviteToken,
} from '@/room/room.utils';
import type { CreateRoomDto } from '@/room/dto/create-room.dto';
import type {
  AddQueueItemDto,
  UpdateScheduleDto,
} from '@/room/dto/room-actions.dto';
import {
  PUBLIC_VIP_USER_SELECT,
  PublicVipFields,
  VipEntitlementInput,
  serializePublicVipFields,
} from '@/vip/vip.entitlement';
import { SeasonsService } from '@/seasons/seasons.service';

const WATCH2GETHER_MIN_SESSION_MS = 10 * 60 * 1000;

const DEFAULT_MAX_PARTICIPANTS = 20;
const ROOM_TTL_HOURS = 24;
const INACTIVITY_TTL_HOURS = 6;
const HISTORY_ENDED_WINDOW_DAYS = 7;
const MAX_PENDING_QUEUE_ITEMS = 50;

const ROOM_AUTHOR_SELECT = {
  id: true,
  name: true,
  userName: true,
  avatar: true,
  ...PUBLIC_VIP_USER_SELECT,
} as const;

const ROOM_DETAIL_SELECT = {
  id: true,
  slug: true,
  creatorId: true,
  hostId: true,
  scheduledAt: true,
  startedAt: true,
  endedAt: true,
  status: true,
  isPublic: true,
  controlLocked: true,
  inviteVersion: true,
  inviteExpiresAt: true,
  inviteRevokedAt: true,
  queue: true,
  animeSlug: true,
  episodeNumber: true,
  maxParticipants: true,
  expiresAt: true,
  lastActivityAt: true,
  createdAt: true,
} as const;

const QUEUE_ITEM_SELECT = {
  id: true,
  roomId: true,
  animeSlug: true,
  episodeNumber: true,
  position: true,
  status: true,
  addedById: true,
  createdAt: true,
  updatedAt: true,
} as const;

type PublicVipAuthor<T> = Omit<T, keyof typeof PUBLIC_VIP_USER_SELECT> &
  PublicVipFields;

function mapPublicVipAuthor<T extends VipEntitlementInput>(
  user: T,
): PublicVipAuthor<T>;
function mapPublicVipAuthor<T extends VipEntitlementInput>(
  user: T | null,
): PublicVipAuthor<T> | null;
function mapPublicVipAuthor<T extends VipEntitlementInput>(
  user: T | undefined,
): PublicVipAuthor<T> | undefined;
function mapPublicVipAuthor<T extends VipEntitlementInput>(
  user: T | null | undefined,
): PublicVipAuthor<T> | null | undefined {
  if (!user) return user;
  const {
    vipTier: _vipTier,
    vipExpiresAt: _vipExpiresAt,
    vipAccumulatedDays: _vipAccumulatedDays,
    vipNameStyle: _vipNameStyle,
    vipAvatarFrame: _vipAvatarFrame,
    ...rest
  } = user;
  return {
    ...rest,
    ...serializePublicVipFields(user),
  };
}

export function getEffectiveHostId(room: {
  creatorId: string;
  hostId?: string | null;
}): string {
  return room.hostId ?? room.creatorId;
}

@Injectable()
export class RoomService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly seasons?: SeasonsService,
  ) {}

  readonly online = new Map<string, number>();

  private getInviteSecret(): string {
    return (
      this.configService?.get<string>('ROOM_INVITE_SECRET') ||
      this.configService?.get<string>('JWT_ACCESS_SECRET') ||
      process.env.ROOM_INVITE_SECRET ||
      process.env.JWT_ACCESS_SECRET ||
      ''
    );
  }

  private requireInviteSecret(): string {
    const secret = this.getInviteSecret();
    if (!secret) {
      throw new InternalServerErrorException(
        'Segredo de convite não configurado.',
      );
    }
    return secret;
  }

  getGuestSecret(): string {
    return this.requireInviteSecret();
  }

  private assertNotEnded(room: {
    status?: RoomStatus;
    endedAt?: Date | null;
  }): void {
    if (room.status === RoomStatus.ENDED || Boolean(room.endedAt)) {
      throw new BadRequestException('Esta sala já foi encerrada.');
    }
  }

  private isHostUser(
    room: { creatorId: string; hostId?: string | null },
    userId?: string,
  ): boolean {
    if (!userId) return false;
    return getEffectiveHostId(room) === userId;
  }

  assertHost(
    room: { creatorId: string; hostId?: string | null },
    userId: string,
  ): void {
    if (!this.isHostUser(room, userId)) {
      throw new ForbiddenException('Apenas o host pode executar esta ação.');
    }
  }

  validateInviteAccess(
    room: {
      id: string;
      slug: string;
      creatorId: string;
      hostId?: string | null;
      isPublic?: boolean;
      inviteVersion?: number;
      inviteExpiresAt?: Date | null;
      inviteRevokedAt?: Date | null;
    },
    userId?: string,
    inviteToken?: string,
  ): { allowed: boolean; reason?: 'missing' | 'invalid' | 'expired' } {
    if (room.isPublic !== false) return { allowed: true };
    if (userId && this.isHostUser(room, userId)) {
      return { allowed: true };
    }
    if (!inviteToken) {
      return { allowed: false, reason: 'missing' };
    }

    const secret = this.getInviteSecret();
    const payload = verifyInviteToken(inviteToken, secret);
    if (!payload) {
      // Check if signature matches but expired by verifying with epoch 0
      const maybeExpired = verifyInviteToken(inviteToken, secret, 0);
      if (maybeExpired && maybeExpired.exp <= Date.now()) {
        return { allowed: false, reason: 'expired' };
      }
      return { allowed: false, reason: 'invalid' };
    }

    const expectedVersion = room.inviteVersion ?? 1;
    if (
      payload.roomId !== room.id ||
      payload.slug !== room.slug ||
      payload.ver !== expectedVersion
    ) {
      return { allowed: false, reason: 'invalid' };
    }

    if (room.inviteExpiresAt && room.inviteExpiresAt.getTime() <= Date.now()) {
      return { allowed: false, reason: 'expired' };
    }

    if (room.inviteRevokedAt && !room.inviteExpiresAt) {
      return { allowed: false, reason: 'invalid' };
    }

    return { allowed: true };
  }

  assertCanAccessRoom(
    room: Parameters<RoomService['validateInviteAccess']>[0],
    userId?: string,
    inviteToken?: string,
  ): void {
    const check = this.validateInviteAccess(room, userId, inviteToken);
    if (!check.allowed) {
      if (check.reason === 'expired') {
        throw new ForbiddenException('O link de convite desta sala expirou.');
      }
      if (check.reason === 'missing') {
        throw new ForbiddenException(
          'Esta sala é somente por convite. Informe um link válido.',
        );
      }
      throw new ForbiddenException('Convite inválido ou revogado.');
    }
  }

  private deriveStatus(room: {
    status?: RoomStatus;
    scheduledAt?: Date | null;
    endedAt?: Date | null;
  }): RoomStatus {
    if (room.endedAt || room.status === RoomStatus.ENDED) {
      return RoomStatus.ENDED;
    }
    if (room.status === RoomStatus.SCHEDULED) {
      if (room.scheduledAt && room.scheduledAt <= new Date()) {
        return RoomStatus.LIVE;
      }
      return RoomStatus.SCHEDULED;
    }
    if (room.scheduledAt && room.scheduledAt > new Date()) {
      return RoomStatus.SCHEDULED;
    }
    return RoomStatus.LIVE;
  }

  async lobby(userId?: string, animeSlug?: string) {
    const now = new Date();
    const trimmedAnimeSlug =
      typeof animeSlug === 'string' ? animeSlug.trim() || undefined : undefined;
    const activeWhere = {
      expiresAt: { gt: now },
      status: { in: [RoomStatus.SCHEDULED, RoomStatus.LIVE] },
    };
    const select = {
      id: true,
      slug: true,
      creatorId: true,
      hostId: true,
      animeSlug: true,
      episodeNumber: true,
      scheduledAt: true,
      endedAt: true,
      status: true,
      isPublic: true,
      controlLocked: true,
      maxParticipants: true,
      queue: true,
    };

    const [rooms, recent] = await Promise.all([
      this.prisma.room.findMany({
        where: {
          ...activeWhere,
          isPublic: true,
          ...(trimmedAnimeSlug ? { animeSlug: trimmedAnimeSlug } : {}),
        },
        select,
        orderBy: [{ status: 'desc' }, { lastActivityAt: 'desc' }],
        take: 100,
      }),
      userId ? this.getUserHistory(userId) : Promise.resolve([]),
    ]);

    const describe = (room: (typeof rooms)[number]) => ({
      ...room,
      hostId: getEffectiveHostId(room),
      participants: this.online.get(room.id) ?? 0,
      status: this.deriveStatus(room),
      queueCount: room.queue.length,
    });

    return {
      rooms: rooms.map(describe),
      recent,
    };
  }

  async getUserHistory(userId: string, limit = 10) {
    const safeLimit = Math.min(Math.max(limit, 1), 30);
    const now = new Date();
    const endedCutoff = new Date(
      now.getTime() - HISTORY_ENDED_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    const visits = await this.prisma.roomVisit.findMany({
      where: {
        userId,
        room: {
          OR: [
            { expiresAt: { gt: now } },
            { endedAt: { gt: endedCutoff } },
            { status: RoomStatus.ENDED, lastActivityAt: { gt: endedCutoff } },
          ],
        },
      },
      select: {
        episodeNumber: true,
        progressSec: true,
        updatedAt: true,
        room: {
          select: {
            id: true,
            slug: true,
            creatorId: true,
            hostId: true,
            animeSlug: true,
            episodeNumber: true,
            scheduledAt: true,
            endedAt: true,
            status: true,
            isPublic: true,
            controlLocked: true,
            maxParticipants: true,
            expiresAt: true,
            queue: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: safeLimit,
    });

    return visits.map((visit) => {
      const hostId = getEffectiveHostId(visit.room);
      return {
        ...visit.room,
        hostId,
        episodeNumber: visit.episodeNumber ?? visit.room.episodeNumber,
        roomEpisodeNumber: visit.room.episodeNumber,
        progressSec: visit.progressSec,
        lastVisitedAt: visit.updatedAt,
        participants: this.online.get(visit.room.id) ?? 0,
        status: this.deriveStatus(visit.room),
        isHost: hostId === userId,
        queueCount: visit.room.queue.length,
      };
    });
  }

  async createRoom(userId: string, dto: CreateRoomDto) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug: dto.animeSlug },
      select: { id: true, slug: true, title: true },
    });
    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const episode = await this.prisma.episode.findFirst({
      where: { animeId: anime.id, number: dto.episodeNumber },
      select: { id: true },
    });
    if (!episode) {
      throw new NotFoundException('Episódio não encontrado.');
    }

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt <= new Date()) {
      throw new BadRequestException('Escolha uma data futura.');
    }

    const status = scheduledAt ? RoomStatus.SCHEDULED : RoomStatus.LIVE;
    const isPublic = dto.isPublic ?? false;
    const inviteSecret = isPublic ? null : this.requireInviteSecret();
    const ttlHours = Math.min(
      Math.max(dto.inviteTtlHours ?? DEFAULT_INVITE_TTL_HOURS, 1),
      MAX_INVITE_TTL_HOURS,
    );
    const inviteExpiresAt = isPublic
      ? null
      : new Date(
          (scheduledAt?.getTime() ?? Date.now()) + ttlHours * 60 * 60 * 1000,
        );

    const expiresAt = new Date(scheduledAt?.getTime() ?? Date.now());
    expiresAt.setHours(expiresAt.getHours() + ROOM_TTL_HOURS);

    const uniqueInitialQueue = Array.from(
      new Set((dto.initialQueue ?? []).filter((n) => n !== dto.episodeNumber)),
    ).slice(0, MAX_PENDING_QUEUE_ITEMS);

    if (uniqueInitialQueue.length > 0) {
      const foundEpisodes = await this.prisma.episode.findMany({
        where: { animeId: anime.id, number: { in: uniqueInitialQueue } },
        select: { number: true },
      });
      const validNums = new Set(foundEpisodes.map((e) => e.number));
      const invalid = uniqueInitialQueue.filter((n) => !validNums.has(n));
      if (invalid.length > 0) {
        throw new BadRequestException(
          `Episódios não encontrados para a fila: ${invalid.join(', ')}.`,
        );
      }
    }

    const createOnce = (slug: string) =>
      this.prisma.room.create({
        data: {
          slug,
          creatorId: userId,
          hostId: userId,
          isPublic,
          status,
          scheduledAt,
          startedAt: status === RoomStatus.LIVE ? new Date() : null,
          controlLocked: dto.controlLocked ?? true,
          inviteVersion: 1,
          inviteExpiresAt,
          queue: uniqueInitialQueue,
          animeSlug: dto.animeSlug,
          episodeNumber: dto.episodeNumber,
          maxParticipants: dto.maxParticipants ?? DEFAULT_MAX_PARTICIPANTS,
          expiresAt,
          queueItems: {
            create: [
              {
                animeSlug: dto.animeSlug,
                episodeNumber: dto.episodeNumber,
                position: 0,
                status: RoomQueueItemStatus.PLAYING,
                addedById: userId,
              },
              ...uniqueInitialQueue.map((epNumber, idx) => ({
                animeSlug: dto.animeSlug,
                episodeNumber: epNumber,
                position: idx + 1,
                status: RoomQueueItemStatus.PENDING,
                addedById: userId,
              })),
            ],
          },
        },
        select: {
          id: true,
          slug: true,
          creatorId: true,
          hostId: true,
          animeSlug: true,
          episodeNumber: true,
          isPublic: true,
          status: true,
          scheduledAt: true,
          controlLocked: true,
          inviteVersion: true,
          inviteExpiresAt: true,
          queue: true,
          maxParticipants: true,
          expiresAt: true,
          createdAt: true,
        },
      });

    let created;
    try {
      created = await createOnce(generateRoomSlug());
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        created = await createOnce(generateRoomSlug());
      } else {
        throw err;
      }
    }

    const inviteToken =
      !isPublic && inviteExpiresAt && inviteSecret
        ? signInviteToken(
            {
              roomId: created.id,
              slug: created.slug,
              ver: created.inviteVersion ?? 1,
              exp: inviteExpiresAt.getTime(),
            },
            inviteSecret,
          )
        : null;

    return {
      ...created,
      hostId: getEffectiveHostId(created),
      inviteToken,
      inviteUrl: inviteToken ? buildInviteUrl(created.slug, inviteToken) : null,
    };
  }

  async getRoomBySlug(slug: string, options?: { allowEnded?: boolean }) {
    const room = await this.prisma.room.findUnique({
      where: { slug },
      select: ROOM_DETAIL_SELECT,
    });

    if (!room) {
      throw new NotFoundException('Sala não encontrada.');
    }

    if (!options?.allowEnded && room.expiresAt < new Date()) {
      throw new NotFoundException('Sala expirada.');
    }

    return room;
  }

  async getRoomDetails(slug: string, userId?: string, inviteToken?: string) {
    const room = await this.getRoomBySlug(slug, { allowEnded: true });
    if (
      room.status !== RoomStatus.ENDED &&
      !room.endedAt &&
      room.expiresAt < new Date()
    ) {
      throw new NotFoundException('Sala expirada.');
    }

    this.assertCanAccessRoom(room, userId, inviteToken);

    const queueItems = await this.getQueueItems(room.id);
    const visit = userId
      ? await this.prisma.roomVisit.findUnique({
          where: { roomId_userId: { roomId: room.id, userId } },
          select: { episodeNumber: true, progressSec: true, updatedAt: true },
        })
      : null;

    const hostId = getEffectiveHostId(room);
    return {
      ...room,
      hostId,
      status: this.deriveStatus(room),
      isHost: hostId === userId,
      queueItems,
      resume: visit
        ? {
            episodeNumber: visit.episodeNumber ?? room.episodeNumber,
            progressSec:
              visit.episodeNumber === room.episodeNumber
                ? visit.progressSec
                : 0,
            updatedAt: visit.updatedAt,
          }
        : null,
    };
  }

  async generateInvite(userId: string, slug: string, ttlHours?: number) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);
    const secret = this.requireInviteSecret();

    const safeTtl = Math.min(
      Math.max(ttlHours ?? DEFAULT_INVITE_TTL_HOURS, 1),
      MAX_INVITE_TTL_HOURS,
    );
    const expiresAt = new Date(Date.now() + safeTtl * 60 * 60 * 1000);
    const nextVersion = (room.inviteVersion ?? 1) + 1;

    await this.prisma.room.update({
      where: { id: room.id },
      data: {
        inviteVersion: nextVersion,
        inviteExpiresAt: expiresAt,
        inviteRevokedAt: null,
        lastActivityAt: new Date(),
      },
    });

    const token = signInviteToken(
      {
        roomId: room.id,
        slug: room.slug,
        ver: nextVersion,
        exp: expiresAt.getTime(),
      },
      secret,
    );

    return {
      token,
      inviteUrl: buildInviteUrl(room.slug, token),
      expiresAt,
      version: nextVersion,
    };
  }

  async revokeInvite(userId: string, slug: string) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const nextVersion = (room.inviteVersion ?? 1) + 1;
    const revokedAt = new Date();
    await this.prisma.room.update({
      where: { id: room.id },
      data: {
        inviteVersion: nextVersion,
        inviteExpiresAt: null,
        inviteRevokedAt: revokedAt,
        lastActivityAt: revokedAt,
      },
    });

    return {
      revoked: true,
      revokedAt,
      version: nextVersion,
    };
  }

  async updateVisibility(userId: string, slug: string, isPublic: boolean) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const updated = await this.prisma.room.update({
      where: { id: room.id },
      data: { isPublic, lastActivityAt: new Date() },
      select: { id: true, slug: true, isPublic: true },
    });

    return updated;
  }

  async updateSchedule(userId: string, slug: string, dto: UpdateScheduleDto) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);

    if (room.status === RoomStatus.ENDED) {
      throw new BadRequestException('Não é possível reagendar sala encerrada.');
    }

    const previousStatus = this.deriveStatus(room);
    const data: {
      scheduledAt?: Date | null;
      startedAt?: Date | null;
      status?: RoomStatus;
      isPublic?: boolean;
      expiresAt?: Date;
      lastActivityAt: Date;
    } = { lastActivityAt: new Date() };

    if (typeof dto.isPublic === 'boolean') {
      data.isPublic = dto.isPublic;
    }

    if (dto.startNow) {
      const now = new Date();
      data.status = RoomStatus.LIVE;
      data.scheduledAt = now;
      data.startedAt = now;
    } else if (dto.scheduledAt) {
      const target = new Date(dto.scheduledAt);
      if (Number.isNaN(target.getTime()) || target <= new Date()) {
        throw new BadRequestException('Escolha uma data futura.');
      }
      data.scheduledAt = target;
      data.status = RoomStatus.SCHEDULED;
      const newExpiry = new Date(target.getTime());
      newExpiry.setHours(newExpiry.getHours() + ROOM_TTL_HOURS);
      data.expiresAt = newExpiry;
    }

    const updated = await this.prisma.room.update({
      where: { id: room.id },
      data,
      select: ROOM_DETAIL_SELECT,
    });

    return {
      previousStatus,
      room: { ...updated, hostId: getEffectiveHostId(updated) },
    };
  }

  async startRoom(userId: string, slug: string) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);

    if (room.status === RoomStatus.ENDED) {
      throw new BadRequestException('Esta sala já foi encerrada.');
    }

    const previousStatus = this.deriveStatus(room);
    const now = new Date();
    const updated = await this.prisma.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.LIVE,
        scheduledAt:
          room.scheduledAt && room.scheduledAt > now
            ? now
            : (room.scheduledAt ?? now),
        startedAt: now,
        lastActivityAt: now,
      },
      select: {
        id: true,
        slug: true,
        status: true,
        scheduledAt: true,
      },
    });

    return {
      ...updated,
      previousStatus,
      startedAt: now.toISOString(),
    };
  }

  async endRoom(userId: string, slug: string) {
    const room = await this.getRoomBySlug(slug, { allowEnded: true });
    this.assertHost(room, userId);

    const previousStatus = this.deriveStatus(room);
    const now = new Date();
    const updated = await this.prisma.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.ENDED,
        endedAt: now,
        lastActivityAt: now,
      },
      select: {
        id: true,
        slug: true,
        status: true,
        endedAt: true,
      },
    });

    const elapsedMs = room.startedAt
      ? now.getTime() - room.startedAt.getTime()
      : 0;
    if (
      previousStatus === RoomStatus.LIVE &&
      elapsedMs >= WATCH2GETHER_MIN_SESSION_MS
    ) {
      const participants = await this.prisma.roomVisit.findMany({
        where: { roomId: room.id },
        distinct: ['userId'],
        select: { userId: true },
      });
      for (const participant of participants) {
        await this.seasons
          ?.awardXp({
            userId: participant.userId,
            action: 'Watch2GetherSession',
            source: room.id,
          })
          .catch(() => undefined);
      }
    }

    return {
      ...updated,
      previousStatus,
      endedAt: now.toISOString(),
    };
  }

  async toggleLock(userId: string, slug: string, locked: boolean) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const updated = await this.prisma.room.update({
      where: { id: room.id },
      data: { controlLocked: locked, lastActivityAt: new Date() },
      select: { id: true, slug: true, controlLocked: true },
    });

    return updated;
  }

  async transferHost(userId: string, slug: string, targetUserId: string) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    if (!targetUserId || targetUserId === userId) {
      throw new BadRequestException(
        'Escolha outro participante para receber o host.',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, userName: true, avatar: true },
    });
    if (!target) {
      throw new NotFoundException('Usuário destino não encontrado.');
    }

    const previousHostId = getEffectiveHostId(room);
    await this.prisma.room.update({
      where: { id: room.id },
      data: { hostId: target.id, lastActivityAt: new Date() },
    });

    return {
      roomId: room.id,
      slug: room.slug,
      previousHostId,
      newHostId: target.id,
      host: target,
    };
  }

  async getQueueItems(roomId: string, tx?: Prisma.TransactionClient) {
    const db = tx ?? this.prisma;
    if (!db.roomQueueItem?.findMany) return [];
    return db.roomQueueItem.findMany({
      where: { roomId },
      select: QUEUE_ITEM_SELECT,
      orderBy: { position: 'asc' },
    });
  }

  private async syncLegacyQueue(
    roomId: string,
    animeSlug: string,
    tx?: Prisma.TransactionClient,
  ) {
    const db = tx ?? this.prisma;
    const items = await this.getQueueItems(roomId, db);
    const pendingSameAnime = items
      .filter(
        (item) =>
          item.status === RoomQueueItemStatus.PENDING &&
          item.animeSlug === animeSlug,
      )
      .map((item) => item.episodeNumber);

    await db.room.update({
      where: { id: roomId },
      data: { queue: pendingSameAnime, lastActivityAt: new Date() },
    });

    return { items, legacyQueue: pendingSameAnime };
  }

  async addQueueItem(userId: string, slug: string, dto: AddQueueItemDto) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const targetAnimeSlug = dto.animeSlug?.trim() || room.animeSlug;
    const episode = await this.prisma.episode.findFirst({
      where: {
        anime: { slug: targetAnimeSlug },
        number: dto.episodeNumber,
      },
      select: { id: true },
    });
    if (!episode) {
      throw new NotFoundException('Episódio não encontrado.');
    }

    let result: {
      items: Awaited<ReturnType<RoomService['getQueueItems']>>;
      legacyQueue: number[];
    } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        result = await this.prisma.$transaction(async (tx) => {
          const existingItems = await this.getQueueItems(room.id, tx);
          const pendingCount = existingItems.filter(
            (i) => i.status === RoomQueueItemStatus.PENDING,
          ).length;
          if (pendingCount >= MAX_PENDING_QUEUE_ITEMS) {
            throw new BadRequestException(
              `A fila atingiu o limite de ${MAX_PENDING_QUEUE_ITEMS} episódios pendentes.`,
            );
          }

          const duplicate = existingItems.some(
            (i) =>
              i.animeSlug === targetAnimeSlug &&
              i.episodeNumber === dto.episodeNumber &&
              (i.status === RoomQueueItemStatus.PENDING ||
                i.status === RoomQueueItemStatus.PLAYING),
          );
          if (duplicate) {
            throw new BadRequestException('Este episódio já está na fila.');
          }

          const nextPosition =
            existingItems.length > 0
              ? Math.max(...existingItems.map((i) => i.position)) + 1
              : 0;

          await tx.roomQueueItem.create({
            data: {
              roomId: room.id,
              animeSlug: targetAnimeSlug,
              episodeNumber: dto.episodeNumber,
              position: nextPosition,
              status: RoomQueueItemStatus.PENDING,
              addedById: userId,
            },
          });

          return this.syncLegacyQueue(room.id, room.animeSlug, tx);
        });
        break;
      } catch (err) {
        if ((err as { code?: string })?.code === 'P2002' && attempt < 2) {
          continue;
        }
        throw err;
      }
    }
    const { items, legacyQueue } = result!;

    return {
      roomId: room.id,
      slug: room.slug,
      animeSlug: room.animeSlug,
      episodeNumber: room.episodeNumber,
      queue: legacyQueue,
      queueItems: items,
      reason: 'add' as const,
    };
  }

  async reorderQueue(userId: string, slug: string, orderedIds: string[]) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const existingItems = await this.getQueueItems(room.id);
    const existingIds = new Set(existingItems.map((i) => i.id));
    const uniqueOrderedIds = Array.from(new Set(orderedIds));

    if (
      uniqueOrderedIds.length !== existingItems.length ||
      uniqueOrderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new BadRequestException(
        'A lista de ordenação deve conter exatamente os itens da fila da sala.',
      );
    }

    const { items, legacyQueue } = await this.prisma.$transaction(
      async (tx) => {
        // Shift to negative offsets first to avoid unique (roomId, position) collisions.
        for (let i = 0; i < uniqueOrderedIds.length; i++) {
          await tx.roomQueueItem.update({
            where: { id: uniqueOrderedIds[i] },
            data: { position: -(i + 1) },
          });
        }
        for (let i = 0; i < uniqueOrderedIds.length; i++) {
          await tx.roomQueueItem.update({
            where: { id: uniqueOrderedIds[i] },
            data: { position: i },
          });
        }
        return this.syncLegacyQueue(room.id, room.animeSlug, tx);
      },
    );

    return {
      roomId: room.id,
      slug: room.slug,
      animeSlug: room.animeSlug,
      episodeNumber: room.episodeNumber,
      queue: legacyQueue,
      queueItems: items,
      reason: 'reorder' as const,
    };
  }

  async removeQueueItem(userId: string, slug: string, itemId: string) {
    const room = await this.getRoomBySlug(slug);
    this.assertHost(room, userId);
    this.assertNotEnded(room);

    const { items, legacyQueue } = await this.prisma.$transaction(
      async (tx) => {
        const item = await tx.roomQueueItem.findUnique({
          where: { id: itemId },
          select: { id: true, roomId: true, status: true },
        });
        if (!item || item.roomId !== room.id) {
          throw new NotFoundException('Item da fila não encontrado.');
        }
        if (item.status === RoomQueueItemStatus.PLAYING) {
          throw new BadRequestException(
            'Não é possível remover o episódio em reprodução.',
          );
        }

        await tx.roomQueueItem.delete({ where: { id: item.id } });
        return this.syncLegacyQueue(room.id, room.animeSlug, tx);
      },
    );

    return {
      roomId: room.id,
      slug: room.slug,
      animeSlug: room.animeSlug,
      episodeNumber: room.episodeNumber,
      queue: legacyQueue,
      queueItems: items,
      reason: 'remove' as const,
    };
  }

  async advanceQueue(
    userId: string,
    slug: string,
    options?: {
      skipped?: boolean;
      reason?: 'next' | 'auto-next';
      allowWhenUnlocked?: boolean;
    },
  ) {
    const room = await this.getRoomBySlug(slug);
    if (!options?.allowWhenUnlocked || room.controlLocked !== false) {
      this.assertHost(room, userId);
    }
    this.assertNotEnded(room);

    const doneStatus = options?.skipped
      ? RoomQueueItemStatus.SKIPPED
      : RoomQueueItemStatus.WATCHED;

    return this.prisma.$transaction(async (tx) => {
      const items = await this.getQueueItems(room.id, tx);
      const currentPlaying = items.find(
        (i) => i.status === RoomQueueItemStatus.PLAYING,
      );
      const nextPending = items.find(
        (i) => i.status === RoomQueueItemStatus.PENDING,
      );

      if (!nextPending) {
        return {
          roomId: room.id,
          slug: room.slug,
          animeSlug: room.animeSlug,
          episodeNumber: room.episodeNumber,
          queue: room.queue,
          queueItems: items,
          advanced: false,
          reason: options?.reason ?? ('next' as const),
        };
      }

      const claimed = tx.roomQueueItem.updateMany
        ? await tx.roomQueueItem.updateMany({
            where: {
              id: nextPending.id,
              status: RoomQueueItemStatus.PENDING,
            },
            data: { status: RoomQueueItemStatus.PLAYING },
          })
        : (await tx.roomQueueItem.update({
            where: { id: nextPending.id },
            data: { status: RoomQueueItemStatus.PLAYING },
          }),
          { count: 1 });

      if (claimed.count === 0) {
        const freshItems = await this.getQueueItems(room.id, tx);
        return {
          roomId: room.id,
          slug: room.slug,
          animeSlug: room.animeSlug,
          episodeNumber: room.episodeNumber,
          queue: room.queue,
          queueItems: freshItems,
          advanced: false,
          reason: options?.reason ?? ('next' as const),
        };
      }

      if (currentPlaying) {
        await tx.roomQueueItem.update({
          where: { id: currentPlaying.id },
          data: { status: doneStatus },
        });
      }
      await tx.room.update({
        where: { id: room.id },
        data: {
          animeSlug: nextPending.animeSlug,
          episodeNumber: nextPending.episodeNumber,
          lastActivityAt: new Date(),
        },
      });
      const { items: updatedItems, legacyQueue } = await this.syncLegacyQueue(
        room.id,
        nextPending.animeSlug,
        tx,
      );

      return {
        roomId: room.id,
        slug: room.slug,
        animeSlug: nextPending.animeSlug,
        episodeNumber: nextPending.episodeNumber,
        queue: legacyQueue,
        queueItems: updatedItems,
        advanced: true,
        reason: options?.reason ?? ('next' as const),
      };
    });
  }

  async saveProgress(
    userId: string,
    slug: string,
    episodeNumber: number,
    progressSec: number,
    options?: { inviteToken?: string; skipAccessCheck?: boolean },
  ) {
    const room = await this.getRoomBySlug(slug, { allowEnded: true });
    if (!options?.skipAccessCheck) {
      this.assertCanAccessRoom(room, userId, options?.inviteToken);
    }
    const safeProgress = Math.max(0, Math.floor(progressSec));
    const safeEpisode = Math.max(1, Math.floor(episodeNumber));

    return this.prisma.roomVisit.upsert({
      where: { roomId_userId: { roomId: room.id, userId } },
      create: {
        roomId: room.id,
        userId,
        episodeNumber: safeEpisode,
        progressSec: safeProgress,
      },
      update: {
        episodeNumber: safeEpisode,
        progressSec: safeProgress,
        updatedAt: new Date(),
      },
    });
  }

  async promoteDueScheduledRooms() {
    const now = new Date();
    const due = await this.prisma.room.findMany({
      where: {
        status: RoomStatus.SCHEDULED,
        scheduledAt: { lte: now },
        expiresAt: { gt: now },
      },
      select: { id: true, slug: true },
    });

    if (due.length === 0) return [];

    await this.prisma.room.updateMany({
      where: { id: { in: due.map((r) => r.id) } },
      data: {
        status: RoomStatus.LIVE,
        startedAt: now,
        lastActivityAt: now,
      },
    });

    return due.map((r) => ({
      roomId: r.id,
      slug: r.slug,
      previousStatus: RoomStatus.SCHEDULED,
      status: RoomStatus.LIVE,
      startedAt: now.toISOString(),
    }));
  }

  async getMessages(roomId: string, limit = 50) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const messages = await this.prisma.roomMessage.findMany({
      where: { roomId },
      take: safeLimit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: ROOM_AUTHOR_SELECT,
        },
      },
    });
    return messages.map((message) => ({
      ...message,
      user: mapPublicVipAuthor(message.user),
    }));
  }

  async assertRoomAcceptsChat(roomId: string): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, expiresAt: true, status: true, endedAt: true },
    });
    if (!room || room.expiresAt < new Date()) {
      throw new BadRequestException('Sala não encontrada ou expirada.');
    }
    this.assertNotEnded(room);
  }

  async createMessage(roomId: string, userId: string, content: string) {
    const trimmed = content.trim().slice(0, 500);
    if (!trimmed) return null;
    await this.assertRoomAcceptsChat(roomId);

    const message = await this.prisma.roomMessage.create({
      data: {
        roomId,
        userId,
        content: trimmed,
      },
      include: {
        user: {
          select: ROOM_AUTHOR_SELECT,
        },
      },
    });

    return {
      ...message,
      user: mapPublicVipAuthor(message.user),
    };
  }

  async touchActivity(roomId: string) {
    const cutoff = new Date(Date.now() - 5 * 60_000);
    await this.prisma.room.updateMany({
      where: { id: roomId, lastActivityAt: { lt: cutoff } },
      data: { lastActivityAt: new Date() },
    });
  }

  async getParticipantCount(roomId: string): Promise<number> {
    const count = await this.prisma.roomMessage.findMany({
      where: { roomId },
      distinct: ['userId'],
      select: { userId: true },
    });
    return count.length;
  }

  async deleteRoom(userId: string, roomId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, creatorId: true, hostId: true },
    });

    if (!room) {
      throw new NotFoundException('Sala não encontrada.');
    }

    this.assertHost(room, userId);

    return this.prisma.room.delete({
      where: { id: room.id },
    });
  }

  async cleanupExpiredRooms() {
    const now = new Date();
    const inactivityCutoff = new Date();
    inactivityCutoff.setHours(
      inactivityCutoff.getHours() - INACTIVITY_TTL_HOURS,
    );

    const expired = await this.prisma.room.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: now } },
          {
            expiresAt: { gt: now },
            lastActivityAt: { lt: inactivityCutoff },
            status: { not: RoomStatus.SCHEDULED },
            OR: [
              { scheduledAt: null },
              { scheduledAt: { lt: inactivityCutoff } },
            ],
          },
        ],
      },
    });

    return expired.count;
  }
}

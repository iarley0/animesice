import { activeSession } from '@/auth/session';
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RoomQueueItemStatus, RoomStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { RoomService, getEffectiveHostId } from '@/room/room.service';
import type {
  HostChangedEvent,
  PermissionDeniedEvent,
  QueueUpdatedEvent,
  RoomLockChangedEvent,
  RoomParticipantPayload,
  RoomStatusChangedEvent,
} from '@/room/room.types';
import { ModerationService } from '@/moderation/moderation.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';
import {
  PUBLIC_VIP_USER_SELECT,
  PublicVipFields,
  serializePublicVipFields,
} from '@/vip/vip.entitlement';
import { verifyGuestToken, type RoomGuestPayload } from '@/room/room.utils';

const MAX_MESSAGES_PER_MINUTE = 15;
const MAX_REACTIONS_PER_MINUTE = 30;
const MAX_MESSAGE_LENGTH = 500;
const DUPLICATE_WINDOW_MS = 3000;
const ALLOWED_CHAT_REACTIONS = new Set(['🔥', '😂', '👏', '😭', '❤️', '😮']);

interface RoomParticipant extends PublicVipFields {
  roomSlug: string;
  userId: string;
  socketId: string;
  userName: string | null;
  name: string | null;
  avatar: string | null;
  isHost: boolean;
  isGuest?: boolean;
}

interface PlayerSyncState {
  currentTime: number;
  isPlaying: boolean;
  updatedAt: number;
}

type HostActionPayload = {
  slug: string;
  action:
    | 'add'
    | 'remove'
    | 'next'
    | 'skip'
    | 'reorder'
    | 'kick'
    | 'transferHost'
    | 'toggleLock'
    | 'startRoom'
    | 'endRoom';
  animeSlug?: string;
  episode?: number;
  itemId?: string;
  orderedIds?: string[];
  userId?: string;
  locked?: boolean;
};

@WebSocketGateway({
  cors: {
    origin: (process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  },
  namespace: '/room',
})
export class RoomGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private userMap = new Map<string, string>();
  private readonly pendingAuth = new WeakMap<Socket, Promise<void>>();
  private messageTimestamps = new Map<string, number[]>();
  private reactionTimestamps = new Map<string, number[]>();
  private lastMessage = new Map<string, { content: string; time: number }>();
  private roomParticipants = new Map<string, Map<string, RoomParticipant>>();
  private guestBans = new Map<string, Map<string, number>>();
  private roomControlLocked = new Map<string, boolean>();
  private readonly lastRoomLeave = new WeakMap<Socket, symbol>();
  private playerState = new Map<string, PlayerSyncState>();

  constructor(
    private readonly roomService: RoomService,
    private readonly moderationService: ModerationService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  handleConnection(client: Socket) {
    const auth = this.authenticate(client);
    this.pendingAuth.set(client, auth);
    return auth;
  }

  private async authenticate(client: Socket) {
    try {
      const guestToken = this.extractGuestToken(client);
      if (guestToken) {
        const guest = verifyGuestToken(
          guestToken,
          this.roomService.getGuestSecret(),
        );
        if (!guest) {
          client.disconnect();
          return;
        }
        (client.data as { guest?: RoomGuestPayload }).guest = guest;
        this.userMap.set(client.id, guest.gid);
        return;
      }

      const token = this.extractToken(client);
      if (!token) {
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync<{
        sub?: unknown;
        sid?: unknown;
      }>(token, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });

      if (
        typeof payload.sub !== 'string' ||
        !(await activeSession(this.prisma, payload.sub, payload.sid))
      ) {
        client.disconnect();
        return;
      }

      const isSuspended = await this.moderationService.isUserSuspended(
        payload.sub,
      );
      if (isSuspended) {
        client.emit('suspended', {
          message: 'Sua conta está suspensa.',
        });
        client.disconnect();
        return;
      }

      const userId = payload.sub;
      client.use((_packet, next) => {
        void activeSession(this.prisma, userId, payload.sid)
          .then((ok) => {
            if (ok) next();
            else client.disconnect(true);
          })
          .catch(() => client.disconnect(true));
      });
      if (client.connected) this.userMap.set(client.id, userId);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const userId = this.userMap.get(client.id);
    this.userMap.delete(client.id);
    if (userId) {
      this.messageTimestamps.delete(userId);
      this.lastMessage.delete(userId);
      const reactions = this.reactionTimestamps.get(userId);
      if (reactions) {
        const now = Date.now();
        const recent = reactions.filter((t) => now - t < 60_000);
        if (recent.length === 0) {
          this.reactionTimestamps.delete(userId);
        } else {
          this.reactionTimestamps.set(userId, recent);
        }
      }
      this.pruneReactionTimestamps(Date.now());
    }
    for (const [roomId, participants] of this.roomParticipants) {
      const participant = participants.get(client.id);
      if (!participant) continue;
      this.removeParticipant(roomId, client.id);
      this.pauseIfLastHostLeft(roomId, participant);
      this.broadcastParticipantList(roomId);
    }
  }

  emitRoomStatusChanged(event: RoomStatusChangedEvent) {
    if (event.status === RoomStatus.ENDED) {
      this.pauseRoomPlayer(event.roomId, 'room-ended');
    }
    this.server?.to(`room:${event.roomId}`).emit('roomStatusChanged', event);
  }

  emitQueueUpdated(event: QueueUpdatedEvent) {
    if (event.reason === 'next' || event.reason === 'auto-next') {
      this.playerState.delete(event.roomId);
    }
    this.server?.to(`room:${event.roomId}`).emit('queueUpdated', event);
    // Retrocompatibilidade com clientes antigos.
    this.server?.to(`room:${event.roomId}`).emit('queueChanged', {
      queue: event.queue,
      episodeNumber: event.episodeNumber,
      animeSlug: event.animeSlug,
    });
  }

  emitRoomLockChanged(event: RoomLockChangedEvent) {
    this.roomControlLocked.set(event.roomId, event.controlLocked);
    this.server?.to(`room:${event.roomId}`).emit('roomLockChanged', event);
  }

  emitHostChanged(event: HostChangedEvent) {
    const participants = this.roomParticipants.get(event.roomId);
    if (participants) {
      for (const participant of participants.values()) {
        participant.isHost = participant.userId === event.newHostId;
      }
    }
    this.server?.to(`room:${event.roomId}`).emit('hostChanged', event);
    this.broadcastParticipantList(event.roomId);
  }

  private emitPermissionDenied(
    client: Socket,
    action: string,
    message = 'Apenas o host pode executar esta ação.',
  ) {
    const payload: PermissionDeniedEvent = { action, message };
    client.emit('permissionDenied', payload);
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { slug: string; inviteToken?: string },
  ) {
    if (typeof data?.slug !== 'string') return;
    const lastLeave = this.lastRoomLeave.get(client);
    await this.pendingAuth.get(client);
    const userId = this.userMap.get(client.id);
    const guest = (client.data as { guest?: RoomGuestPayload }).guest ?? null;
    if (
      !userId ||
      !client.connected ||
      this.lastRoomLeave.get(client) !== lastLeave
    )
      return;

    try {
      const room = await this.roomService.getRoomBySlug(data.slug, {
        allowEnded: true,
      });

      if (room.status === RoomStatus.ENDED || room.endedAt) {
        client.emit('roomEnded', {
          roomId: room.id,
          slug: room.slug,
          message: 'Esta sala foi encerrada.',
        });
        return;
      }

      if (room.expiresAt && room.expiresAt < new Date()) {
        client.emit('error', { message: 'Sala expirada.' });
        return;
      }

      const inviteCheck = this.roomService.validateInviteAccess(
        room,
        guest ? undefined : userId,
        data.inviteToken,
      );
      if (!inviteCheck.allowed) {
        client.emit('inviteInvalid', {
          reason: inviteCheck.reason ?? 'invalid',
          message:
            inviteCheck.reason === 'expired'
              ? 'O link de convite expirou.'
              : inviteCheck.reason === 'missing'
                ? 'Esta sala é somente por convite.'
                : 'Convite inválido ou revogado.',
        });
        return;
      }

      if (guest && (guest.roomId !== room.id || guest.slug !== room.slug)) {
        client.emit('error', {
          message: 'Sessão de convidado inválida para esta sala.',
        });
        return;
      }

      if (guest && this.isGuestBanned(room.id, guest.gid)) {
        client.emit('removed');
        return;
      }

      if (!guest) {
        const ban = await this.prisma.roomBan?.findUnique({
          where: { roomId_userId: { roomId: room.id, userId } },
          select: { expiresAt: true },
        });
        if (ban && ban.expiresAt > new Date()) {
          client.emit('removed');
          return;
        }
      }

      const user = guest
        ? null
        : await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
              id: true,
              name: true,
              userName: true,
              avatar: true,
              ...PUBLIC_VIP_USER_SELECT,
            },
          });
      if (!client.connected || this.lastRoomLeave.get(client) !== lastLeave)
        return;

      const participants = this.roomParticipants.get(room.id);
      const uniqueUsers = new Set(
        Array.from(participants?.values() ?? []).map((item) => item.userId),
      );
      if (
        !client.rooms.has(`room:${room.id}`) &&
        !uniqueUsers.has(userId) &&
        uniqueUsers.size >= room.maxParticipants
      ) {
        client.emit('roomFull', {
          message: 'Sala cheia.',
        });
        return;
      }

      const effectiveHostId = getEffectiveHostId(room);
      const isHost = !guest && effectiveHostId === userId;
      const participant: RoomParticipant = {
        roomSlug: room.slug,
        userId,
        socketId: client.id,
        userName: guest ? null : (user?.userName ?? null),
        name: guest ? guest.name : (user?.name ?? null),
        avatar: guest ? null : (user?.avatar ?? null),
        isHost,
        isGuest: Boolean(guest),
        ...serializePublicVipFields(guest ? null : user),
      };
      this.addParticipant(room.id, participant);

      try {
        await client.join(`room:${room.id}`);
      } catch (error) {
        if (
          this.roomParticipants.get(room.id)?.get(client.id) === participant
        ) {
          this.removeParticipant(room.id, client.id);
        }
        throw error;
      }

      if (isHost) {
        await this.roomService.touchActivity(room.id);
      }
      if (this.roomParticipants.get(room.id)?.get(client.id) !== participant)
        return;

      const visit = guest
        ? null
        : await this.prisma.roomVisit.upsert({
            where: { roomId_userId: { roomId: room.id, userId } },
            create: {
              roomId: room.id,
              userId,
              episodeNumber: room.episodeNumber,
              progressSec: 0,
            },
            update: { updatedAt: new Date() },
            select: { episodeNumber: true, progressSec: true },
          });

      const queueItems = await this.roomService.getQueueItems(room.id);
      const controlLocked = room.controlLocked ?? true;
      this.roomControlLocked.set(room.id, controlLocked);
      const resumeAtSec =
        visit && visit.episodeNumber === room.episodeNumber
          ? visit.progressSec
          : 0;

      client.emit('joinedRoom', {
        roomId: room.id,
        slug: room.slug,
        animeSlug: room.animeSlug,
        episodeNumber: room.episodeNumber,
        isHost,
        hostId: effectiveHostId,
        status: room.status ?? RoomStatus.LIVE,
        scheduledAt: room.scheduledAt ?? null,
        controlLocked,
        queueItems,
        resumeAtSec,
        isGuest: Boolean(guest),
        guestName: guest?.name ?? null,
      });

      const player = this.playerState.get(room.id);
      if (player) {
        client.emit('playerSync', this.serializePlayerState(player, 'host'));
      }

      this.broadcastParticipantList(room.id);
    } catch {
      client.emit('error', { message: 'Sala não encontrada.' });
    }
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() _data: { slug: string },
  ) {
    this.lastRoomLeave.set(client, Symbol());
    for (const room of client.rooms) {
      if (room.startsWith('room:')) {
        const roomId = room.slice(5);
        const participant = this.roomParticipants.get(roomId)?.get(client.id);
        this.removeParticipant(roomId, client.id);
        void client.leave(room);
        if (participant) this.pauseIfLastHostLeft(roomId, participant);
        this.broadcastParticipantList(roomId);
      }
    }
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string; content: string },
  ) {
    const userId = this.userMap.get(client.id);
    const guest = (client.data as { guest?: RoomGuestPayload }).guest ?? null;
    if (!userId || typeof data?.content !== 'string') return;
    if (typeof data?.slug !== 'string') return;

    if (!guest) {
      const isSuspended = await this.moderationService.isUserSuspended(userId);
      if (isSuspended) {
        client.emit('error', {
          message: 'Sua conta está suspensa.',
        });
        return;
      }
    }

    if (!this.checkRateLimit(userId)) {
      client.emit('rateLimited', {
        message: 'Muitas mensagens. Aguarde um momento.',
      });
      return;
    }

    const trimmed = data.content.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!trimmed) return;

    if (this.isDuplicate(userId, trimmed)) {
      client.emit('duplicate', { message: 'Mensagem duplicada.' });
      return;
    }

    try {
      const room = await this.roomService.getRoomBySlug(data.slug, {
        allowEnded: true,
      });
      if (room.status === RoomStatus.ENDED || room.endedAt) {
        client.emit('roomEnded', {
          roomId: room.id,
          slug: room.slug,
          message: 'Esta sala foi encerrada.',
        });
        return;
      }
      if (!client.rooms.has(`room:${room.id}`)) return;

      if (guest) {
        await this.roomService.assertRoomAcceptsChat(room.id);
        const message = {
          id: `guest-${randomUUID()}`,
          roomId: room.id,
          userId: guest.gid,
          content: trimmed,
          createdAt: new Date().toISOString(),
          user: {
            id: guest.gid,
            name: guest.name,
            userName: null,
            avatar: null,
            isVip: false,
            isGuest: true,
          },
        };
        await this.roomService.touchActivity(room.id);
        this.server.to(`room:${room.id}`).emit('newMessage', message);
        return;
      }

      const message = await this.roomService.createMessage(
        room.id,
        userId,
        trimmed,
      );

      if (!message) return;

      await this.roomService.touchActivity(room.id);
      this.server.to(`room:${room.id}`).emit('newMessage', message);
    } catch {
      client.emit('error', { message: 'Falha ao enviar mensagem.' });
    }
  }

  @SubscribeMessage('loadHistory')
  async handleLoadHistory(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string },
  ) {
    if (typeof data?.slug !== 'string') return;
    try {
      const room = await this.roomService.getRoomBySlug(data.slug);
      if (!client.rooms.has(`room:${room.id}`)) return;
      const messages = await this.roomService.getMessages(room.id);
      client.emit('messageHistory', messages);
    } catch {
      client.emit('error', { message: 'Sala não encontrada.' });
    }
  }

  @SubscribeMessage('saveProgress')
  async handleSaveProgress(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { slug: string; episodeNumber: number; progressSec: number },
  ) {
    const userId = this.userMap.get(client.id);
    const guest = (client.data as { guest?: RoomGuestPayload }).guest ?? null;
    if (!userId || guest || typeof data?.slug !== 'string') return;
    if (
      !Number.isFinite(data.episodeNumber) ||
      data.episodeNumber < 1 ||
      !Number.isFinite(data.progressSec) ||
      data.progressSec < 0
    ) {
      return;
    }

    const membership = this.findMembership(client.id, data.slug);
    if (!membership || !client.rooms.has(`room:${membership.roomId}`)) return;

    await this.roomService
      .saveProgress(userId, data.slug, data.episodeNumber, data.progressSec, {
        skipAccessCheck: true,
      })
      .catch(() => undefined);
    try {
      await this.roomService.touchActivity(membership.roomId);
    } catch {
      // ignore activity update failures during progress saves
    }
  }

  @SubscribeMessage('episodeEnded')
  async handleEpisodeEnded(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string; episodeNumber?: number },
  ) {
    if (typeof data?.slug !== 'string') return;
    const member = this.findMembership(client.id, data.slug);
    if (!member || !client.rooms.has(`room:${member.roomId}`)) return;
    const isLocked = this.roomControlLocked.get(member.roomId) !== false;
    if (
      member.participant.isGuest ||
      (!member.participant.isHost && isLocked)
    ) {
      this.emitPermissionDenied(
        client,
        'episodeEnded',
        'Apenas o host pode avançar a fila automaticamente.',
      );
      return;
    }

    try {
      const result = await this.roomService.advanceQueue(
        member.participant.userId,
        data.slug,
        {
          reason: 'auto-next',
          skipped: false,
          allowWhenUnlocked: !member.participant.isHost && !isLocked,
        },
      );
      if (result.advanced) {
        this.emitQueueUpdated({
          roomId: result.roomId,
          slug: result.slug,
          animeSlug: result.animeSlug,
          episodeNumber: result.episodeNumber,
          queue: result.queue,
          queueItems: result.queueItems,
          reason: 'auto-next',
        });
      }
    } catch {
      client.emit('error', {
        message: 'Não foi possível avançar para o próximo episódio.',
      });
    }
  }

  @SubscribeMessage('hostAction')
  async hostAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: HostActionPayload,
  ) {
    if (typeof data?.slug !== 'string') return;
    const member = this.findMembership(client.id, data.slug);
    if (!member || !client.rooms.has(`room:${member.roomId}`)) return;
    if (!member.participant.isHost) {
      this.emitPermissionDenied(client, data.action ?? 'hostAction');
      return;
    }

    const { roomId, participant } = member;

    try {
      if (data.action === 'kick') {
        if (typeof data.userId !== 'string' || !data.userId) return;
        const room = await this.roomService.getRoomBySlug(data.slug);
        if (
          getEffectiveHostId(room) !== participant.userId ||
          room.id !== roomId
        ) {
          this.emitPermissionDenied(client, 'kick');
          return;
        }
        const targetIsGuest = Array.from(
          this.roomParticipants.get(roomId)?.values() ?? [],
        ).some((p) => p.userId === data.userId && p.isGuest);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        if (targetIsGuest) {
          let bans = this.guestBans.get(roomId);
          if (!bans) {
            bans = new Map();
            this.guestBans.set(roomId, bans);
          }
          bans.set(data.userId, expiresAt.getTime());
        } else {
          await this.prisma.roomBan?.upsert({
            where: { roomId_userId: { roomId, userId: data.userId } },
            create: { roomId, userId: data.userId, expiresAt },
            update: { expiresAt },
          });
        }
        for (const p of this.roomParticipants.get(roomId)?.values() ?? []) {
          if (!p.isHost && p.userId === data.userId) {
            this.server.to(p.socketId).emit('removed');
            this.server.in(p.socketId).disconnectSockets(true);
          }
        }
        return;
      }

      if (data.action === 'transferHost') {
        if (typeof data.userId !== 'string' || !data.userId) return;
        const transferred = await this.roomService.transferHost(
          participant.userId,
          data.slug,
          data.userId,
        );
        this.emitHostChanged(transferred);
        return;
      }

      if (data.action === 'toggleLock') {
        if (typeof data.locked !== 'boolean') return;
        const updated = await this.roomService.toggleLock(
          participant.userId,
          data.slug,
          data.locked,
        );
        this.emitRoomLockChanged({
          roomId: updated.id,
          slug: updated.slug,
          controlLocked: updated.controlLocked,
        });
        return;
      }

      if (data.action === 'startRoom') {
        const started = await this.roomService.startRoom(
          participant.userId,
          data.slug,
        );
        this.emitRoomStatusChanged({
          roomId: started.id,
          slug: started.slug,
          previousStatus: started.previousStatus,
          status: RoomStatus.LIVE,
          startedAt: started.startedAt,
        });
        return;
      }

      if (data.action === 'endRoom') {
        const ended = await this.roomService.endRoom(
          participant.userId,
          data.slug,
        );
        this.emitRoomStatusChanged({
          roomId: ended.id,
          slug: ended.slug,
          previousStatus: ended.previousStatus,
          status: RoomStatus.ENDED,
          endedAt: ended.endedAt,
        });
        return;
      }

      if (data.action === 'add') {
        if (
          typeof data.episode !== 'number' ||
          !Number.isInteger(data.episode) ||
          data.episode < 1
        ) {
          throw new Error('Episódio inválido.');
        }
        const updated = await this.roomService.addQueueItem(
          participant.userId,
          data.slug,
          { animeSlug: data.animeSlug, episodeNumber: data.episode },
        );
        this.emitQueueUpdated(updated);
        return;
      }

      if (data.action === 'remove') {
        let targetItemId = data.itemId;
        if (!targetItemId && typeof data.episode === 'number') {
          const items = await this.roomService.getQueueItems(roomId);
          targetItemId = items.find(
            (item) =>
              item.episodeNumber === data.episode &&
              item.status === RoomQueueItemStatus.PENDING,
          )?.id;
        }
        if (!targetItemId) throw new Error('Item da fila não encontrado.');
        const updated = await this.roomService.removeQueueItem(
          participant.userId,
          data.slug,
          targetItemId,
        );
        this.emitQueueUpdated(updated);
        return;
      }

      if (data.action === 'reorder') {
        if (!Array.isArray(data.orderedIds) || data.orderedIds.length === 0) {
          throw new Error('Lista de ordenação inválida.');
        }
        const updated = await this.roomService.reorderQueue(
          participant.userId,
          data.slug,
          data.orderedIds,
        );
        this.emitQueueUpdated(updated);
        return;
      }

      if (data.action === 'next' || data.action === 'skip') {
        const updated = await this.roomService.advanceQueue(
          participant.userId,
          data.slug,
          { skipped: data.action === 'skip', reason: 'next' },
        );
        if (updated.advanced) {
          this.emitQueueUpdated({
            roomId: updated.roomId,
            slug: updated.slug,
            animeSlug: updated.animeSlug,
            episodeNumber: updated.episodeNumber,
            queue: updated.queue,
            queueItems: updated.queueItems,
            reason: 'next',
          });
        }
        return;
      }

      throw new Error('Ação desconhecida.');
    } catch {
      client.emit('error', {
        message: 'Não foi possível alterar a sala. Confira os dados.',
      });
    }
  }

  @SubscribeMessage('playerSync')
  handlePlayerSync(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      slug: string;
      currentTime: number;
      isPlaying: boolean;
      action?: 'play' | 'pause' | 'seek';
    },
  ) {
    const userId = this.userMap.get(client.id);
    if (!userId || typeof data?.slug !== 'string') return;

    if (
      !Number.isFinite(data.currentTime) ||
      data.currentTime < 0 ||
      typeof data.isPlaying !== 'boolean'
    ) {
      return;
    }

    const membership = this.findMembership(client.id, data.slug);
    if (!membership) return;
    const { roomId, participant } = membership;
    const channel = `room:${roomId}`;
    if (!client.rooms.has(channel)) return;

    const isLocked = this.roomControlLocked.get(roomId) !== false;
    if (participant.isGuest || (!participant.isHost && isLocked)) {
      this.emitPermissionDenied(
        client,
        data.action ?? 'playerSync',
        'Apenas o host pode controlar a reprodução.',
      );
      return;
    }

    const now = Date.now();
    this.playerState.set(roomId, {
      currentTime: data.currentTime,
      isPlaying: data.isPlaying,
      updatedAt: now,
    });

    this.server
      .to(channel)
      .emit(
        'playerSync',
        this.serializePlayerState(this.playerState.get(roomId)!, userId),
      );
  }

  @SubscribeMessage('requestSync')
  handleRequestSync(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string },
  ) {
    if (typeof data?.slug !== 'string') return;
    const membership = this.findMembership(client.id, data.slug);
    if (!membership || !client.rooms.has(`room:${membership.roomId}`)) return;
    const state = this.playerState.get(membership.roomId);
    if (state) {
      client.emit('playerSync', this.serializePlayerState(state, 'host'));
    }
  }

  @SubscribeMessage('getParticipants')
  handleGetParticipants(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string },
  ) {
    if (typeof data?.slug !== 'string') return;
    const membership = this.findMembership(client.id, data.slug);
    if (membership && client.rooms.has(`room:${membership.roomId}`)) {
      this.broadcastParticipantList(membership.roomId, client);
    }
  }

  @SubscribeMessage('chatReaction')
  handleChatReaction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { slug: string; emoji: string },
  ) {
    const userId = this.userMap.get(client.id);
    if (!userId || typeof data?.slug !== 'string') return;
    if (
      typeof data.emoji !== 'string' ||
      !ALLOWED_CHAT_REACTIONS.has(data.emoji)
    ) {
      return;
    }
    const membership = this.findMembership(client.id, data.slug);
    if (!membership || !client.rooms.has(`room:${membership.roomId}`)) return;
    if (!this.checkReactionRateLimit(userId)) {
      client.emit('rateLimited', {
        message: 'Muitas reações. Aguarde um momento.',
      });
      return;
    }
    this.server.to(`room:${membership.roomId}`).emit('chatReaction', {
      emoji: data.emoji,
      userId,
      userName: membership.participant.userName ?? membership.participant.name,
      createdAt: new Date().toISOString(),
    });
  }

  private checkReactionRateLimit(clientId: string): boolean {
    const now = Date.now();
    const timestamps = this.reactionTimestamps.get(clientId) ?? [];
    const recent = timestamps.filter((t) => now - t < 60_000);
    if (recent.length >= MAX_REACTIONS_PER_MINUTE) {
      return false;
    }
    recent.push(now);
    // Atualiza ordem de inserção para que eventual evicção remova os mais antigos.
    this.reactionTimestamps.delete(clientId);
    this.reactionTimestamps.set(clientId, recent);
    this.pruneReactionTimestamps(now);
    return true;
  }

  private pruneReactionTimestamps(now: number): void {
    const MAX_ENTRIES = 5_000;
    if (this.reactionTimestamps.size <= MAX_ENTRIES) return;
    for (const [uid, times] of this.reactionTimestamps) {
      if (times.every((t) => now - t >= 60_000)) {
        this.reactionTimestamps.delete(uid);
      }
    }
    while (this.reactionTimestamps.size > MAX_ENTRIES) {
      const oldest = this.reactionTimestamps.keys().next().value;
      if (oldest === undefined) break;
      this.reactionTimestamps.delete(oldest);
    }
  }

  private checkRateLimit(clientId: string): boolean {
    const now = Date.now();
    const timestamps = this.messageTimestamps.get(clientId) ?? [];
    const recent = timestamps.filter((t) => now - t < 60_000);
    if (recent.length >= MAX_MESSAGES_PER_MINUTE) {
      return false;
    }
    recent.push(now);
    this.messageTimestamps.set(clientId, recent);
    return true;
  }

  private isDuplicate(clientId: string, content: string): boolean {
    const last = this.lastMessage.get(clientId);
    const now = Date.now();
    if (
      last &&
      last.content === content &&
      now - last.time < DUPLICATE_WINDOW_MS
    ) {
      return true;
    }
    this.lastMessage.set(clientId, { content, time: now });
    return false;
  }

  private addParticipant(roomId: string, participant: RoomParticipant) {
    if (!this.roomParticipants.has(roomId)) {
      this.roomParticipants.set(roomId, new Map());
    }
    this.roomParticipants.get(roomId)!.set(participant.socketId, participant);
  }

  private findMembership(socketId: string, roomSlug: string) {
    for (const [roomId, participants] of this.roomParticipants) {
      const participant = participants.get(socketId);
      if (participant?.roomSlug === roomSlug) return { roomId, participant };
    }
    return null;
  }

  private removeParticipant(roomId: string, socketId: string) {
    this.roomParticipants.get(roomId)?.delete(socketId);
    if (this.roomParticipants.get(roomId)?.size === 0) {
      this.roomParticipants.delete(roomId);
      this.playerState.delete(roomId);
    }
  }

  private broadcastParticipantList(roomId: string, target?: Socket) {
    const participants = this.roomParticipants.get(roomId);
    const uniqueParticipants = new Map<string, RoomParticipant>();
    for (const participant of participants?.values() ?? []) {
      uniqueParticipants.set(participant.userId, participant);
    }
    if (uniqueParticipants.size) {
      this.roomService.online.set(roomId, uniqueParticipants.size);
    } else {
      this.roomService.online.delete(roomId);
    }
    const list: RoomParticipantPayload[] = participants
      ? Array.from(uniqueParticipants.values()).map((p) => ({
          userId: p.userId,
          userName: p.userName,
          name: p.name,
          avatar: p.avatar,
          isHost: p.isHost,
          ...(p.isGuest ? { isGuest: true } : {}),
          isVip: p.isVip,
          vipTier: p.vipTier,
          vipMonths: p.vipMonths,
          vipNameStyle: p.vipNameStyle,
          vipAvatarFrame: p.vipAvatarFrame,
        }))
      : [];

    const emit = target ?? this.server.to(`room:${roomId}`);
    emit.emit('participantList', list);
  }

  private serializePlayerState(state: PlayerSyncState, origin: string) {
    const elapsed = state.isPlaying
      ? Math.max(0, (Date.now() - state.updatedAt) / 1000)
      : 0;
    return {
      currentTime: state.currentTime + elapsed,
      isPlaying: state.isPlaying,
      origin,
    };
  }

  private pauseRoomPlayer(roomId: string, origin: string) {
    const state = this.playerState.get(roomId);
    if (!state?.isPlaying) return;
    const pausedState: PlayerSyncState = {
      currentTime:
        state.currentTime + Math.max(0, (Date.now() - state.updatedAt) / 1000),
      isPlaying: false,
      updatedAt: Date.now(),
    };
    this.playerState.set(roomId, pausedState);
    this.server
      ?.to(`room:${roomId}`)
      .emit('playerSync', this.serializePlayerState(pausedState, origin));
  }

  private pauseIfLastHostLeft(roomId: string, participant: RoomParticipant) {
    if (!participant.isHost) return;
    const hostStillConnected = Array.from(
      this.roomParticipants.get(roomId)?.values() ?? [],
    ).some((item) => item.isHost);
    if (hostStillConnected) return;

    this.pauseRoomPlayer(roomId, 'host-left');
  }

  private isGuestBanned(roomId: string, gid: string): boolean {
    const bans = this.guestBans.get(roomId);
    if (!bans) return false;
    const expiresAt = bans.get(gid);
    if (!expiresAt) return false;
    if (expiresAt <= Date.now()) {
      bans.delete(gid);
      if (bans.size === 0) this.guestBans.delete(roomId);
      return false;
    }
    return true;
  }

  private extractGuestToken(client: Socket): string | null {
    const auth = client.handshake.auth as Record<string, unknown> | undefined;
    if (auth && typeof auth.guestToken === 'string' && auth.guestToken) {
      return auth.guestToken;
    }
    return null;
  }

  private extractToken(client: Socket): string | null {
    const cookieHeader = client.handshake.headers.cookie;
    if (typeof cookieHeader === 'string') {
      const match = cookieHeader.match(/(?:^|;\s*)access_token=([^;]+)/);
      if (match?.[1]) {
        try {
          return decodeURIComponent(match[1]);
        } catch {
          return null;
        }
      }
    }
    const auth = client.handshake.auth;
    if (auth && typeof auth.token === 'string') return auth.token;
    return null;
  }
}

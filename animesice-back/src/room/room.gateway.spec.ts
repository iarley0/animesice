import { Test } from '@nestjs/testing';
import { RoomGateway } from './room.gateway';
import { RoomService } from '@/room/room.service';
import { ModerationService } from '@/moderation/moderation.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';
import { signGuestToken } from './room.utils';

function makeSocket(overrides: Record<string, any> = {}) {
  return {
    id: 'sock1',
    connected: true,
    emit: jest.fn(),
    join: jest.fn(),
    leave: jest.fn(),
    disconnect: jest.fn(),
    to: jest.fn().mockReturnThis(),
    data: {},
    use: jest.fn(),
    rooms: new Set<string>(),
    handshake: { auth: {}, headers: {} },
    request: { user: { id: 'user-1' } },
    ...overrides,
  } as any;
}

function makeParticipant(overrides: Record<string, any> = {}) {
  return {
    roomSlug: 'abc',
    userId: 'user-1',
    socketId: 'sock1',
    userName: 'alice',
    name: 'Alice',
    avatar: 'a.png',
    isHost: false,
    ...overrides,
  };
}

const makeRoom = (overrides: Record<string, any> = {}) => ({
  id: 'r1',
  slug: 'abc',
  creatorId: 'user-1',
  animeSlug: 'solo',
  episodeNumber: 1,
  maxParticipants: 20,
  expiresAt: new Date(Date.now() + 3_600_000),
  lastActivityAt: new Date(),
  createdAt: new Date(),
  ...overrides,
});

describe('RoomGateway', () => {
  let gateway: RoomGateway;
  let server: any;

  const mocks = {
    roomService: {
      online: new Map<string, number>(),
      getRoomBySlug: jest.fn(),
      getMessages: jest.fn(),
      createMessage: jest.fn(),
      touchActivity: jest.fn(),
      validateInviteAccess: jest.fn().mockReturnValue({ allowed: true }),
      getQueueItems: jest.fn().mockResolvedValue([]),
      addQueueItem: jest.fn(),
      removeQueueItem: jest.fn(),
      reorderQueue: jest.fn(),
      advanceQueue: jest.fn(),
      transferHost: jest.fn(),
      toggleLock: jest.fn(),
      startRoom: jest.fn(),
      endRoom: jest.fn(),
      saveProgress: jest.fn().mockResolvedValue({}),
      getGuestSecret: jest.fn().mockReturnValue('guest-secret'),
      assertRoomAcceptsChat: jest.fn().mockResolvedValue(undefined),
    },
    moderationService: {
      isUserSuspended: jest.fn(),
    },
    jwtService: {
      verifyAsync: jest.fn(),
    },
    configService: {
      get: jest.fn(),
    },
    prisma: {
      refreshToken: { findFirst: jest.fn() },
      room: { updateMany: jest.fn() },
      episode: { findFirst: jest.fn() },
      roomVisit: { upsert: jest.fn() },
      roomBan: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
      },
      user: { findUnique: jest.fn() },
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        RoomGateway,
        { provide: RoomService, useValue: mocks.roomService },
        { provide: ModerationService, useValue: mocks.moderationService },
        { provide: JwtService, useValue: mocks.jwtService },
        { provide: ConfigService, useValue: mocks.configService },
        { provide: PrismaService, useValue: mocks.prisma },
      ],
    }).compile();

    gateway = moduleRef.get(RoomGateway);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mocks.roomService.validateInviteAccess.mockReturnValue({ allowed: true });
    mocks.roomService.getQueueItems.mockResolvedValue([]);
    mocks.roomService.saveProgress.mockResolvedValue({});
    mocks.prisma.refreshToken.findFirst.mockResolvedValue({
      updatedAt: new Date(),
    });
    mocks.configService.get.mockReturnValue('test-secret');
    server = { to: jest.fn().mockReturnThis(), emit: jest.fn() };
    (gateway as any).server = server;
    (gateway as any).userMap.clear();
    (gateway as any).messageTimestamps.clear();
    (gateway as any).lastMessage.clear();
    (gateway as any).roomParticipants.clear();
    (gateway as any).playerState.clear();
  });

  function addParticipant(roomId: string, participant: any) {
    if (!(gateway as any).roomParticipants.has(roomId)) {
      (gateway as any).roomParticipants.set(roomId, new Map());
    }
    (gateway as any).roomParticipants
      .get(roomId)
      .set(participant.socketId, participant);
  }

  describe('handleConnection', () => {
    it('joins when the client requests admission before authentication completes', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'guest' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-2',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());

      const connection = gateway.handleConnection(socket);
      const join = gateway.handleJoinRoom(socket, { slug: 'abc' });
      await Promise.all([connection, join]);

      expect(socket.join).toHaveBeenCalledWith('room:r1');
      expect(socket.emit).toHaveBeenCalledWith(
        'joinedRoom',
        expect.objectContaining({ slug: 'abc', isHost: false }),
      );
    });

    it('cancels a join when the connected socket leaves during the profile lookup', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'guest' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-2',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleConnection(socket);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.prisma.user.findUnique.mockImplementationOnce(() => {
        gateway.handleLeaveRoom(socket, { slug: 'abc' });
        return Promise.resolve(null);
      });

      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(socket.join).not.toHaveBeenCalled();
      expect(socket.emit).not.toHaveBeenCalledWith(
        'joinedRoom',
        expect.anything(),
      );
    });
    it('does not reserve room capacity after a socket disconnects mid-join', async () => {
      const host = makeSocket({
        connected: true,
        handshake: { auth: { token: 'host' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValueOnce({
        sid: 'session',
        sub: 'user-1',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleConnection(host);
      mocks.roomService.getRoomBySlug.mockResolvedValue(
        makeRoom({ maxParticipants: 1 }),
      );
      mocks.prisma.user.findUnique
        .mockImplementationOnce(() => {
          host.connected = false;
          gateway.handleDisconnect(host);
          return Promise.resolve(null);
        })
        .mockResolvedValue(null);
      await gateway.handleJoinRoom(host, { slug: 'abc' });

      const guest = makeSocket({
        id: 'sock2',
        connected: true,
        handshake: { auth: { token: 'guest' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValueOnce({
        sid: 'session',
        sub: 'user-2',
      });
      await gateway.handleConnection(guest);
      await gateway.handleJoinRoom(guest, { slug: 'abc' });

      expect(guest.emit).toHaveBeenCalledWith(
        'joinedRoom',
        expect.objectContaining({ slug: 'abc' }),
      );
    });
    it('desconecta quando não há token', async () => {
      const socket = makeSocket();
      await gateway.handleConnection(socket);
      expect(socket.disconnect).toHaveBeenCalled();
      expect(mocks.jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it('conecta com token via cookie', async () => {
      const socket = makeSocket({
        handshake: {
          auth: {},
          headers: { cookie: 'access_token=token-cookie; path=/' },
        },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-1',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleConnection(socket);
      expect(socket.disconnect).not.toHaveBeenCalled();
      expect(mocks.jwtService.verifyAsync).toHaveBeenCalledWith(
        'token-cookie',
        {
          secret: 'test-secret',
        },
      );
      expect((gateway as any).userMap.get('sock1')).toBe('user-1');
    });

    it('conecta com token via auth quando não há cookie', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'token-auth' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-1',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleConnection(socket);
      expect(mocks.jwtService.verifyAsync).toHaveBeenCalledWith('token-auth', {
        secret: 'test-secret',
      });
      expect((gateway as any).userMap.get('sock1')).toBe('user-1');
    });

    it('usa auth quando o cookie não contém access_token', async () => {
      const socket = makeSocket({
        handshake: {
          auth: { token: 'token-auth' },
          headers: { cookie: 'outro=1' },
        },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-1',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleConnection(socket);
      expect(mocks.jwtService.verifyAsync).toHaveBeenCalledWith('token-auth', {
        secret: 'test-secret',
      });
    });

    it('desconecta quando sub do payload não é string', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'token-auth' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({ sub: 123 });
      await gateway.handleConnection(socket);
      expect(socket.disconnect).toHaveBeenCalled();
      expect((gateway as any).userMap.has('sock1')).toBe(false);
    });

    it('desconecta e emite suspended quando usuário está suspenso', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'token-auth' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockResolvedValue({
        sid: 'session',
        sub: 'user-1',
      });
      mocks.moderationService.isUserSuspended.mockResolvedValue(true);
      await gateway.handleConnection(socket);
      expect(socket.emit).toHaveBeenCalledWith('suspended', {
        message: 'Sua conta está suspensa.',
      });
      expect(socket.disconnect).toHaveBeenCalled();
    });

    it('desconecta quando a verificação do token falha', async () => {
      const socket = makeSocket({
        handshake: { auth: { token: 'token-invalido' }, headers: {} },
      });
      mocks.jwtService.verifyAsync.mockRejectedValue(
        new Error('token inválido'),
      );
      await gateway.handleConnection(socket);
      expect(socket.disconnect).toHaveBeenCalled();
      expect((gateway as any).userMap.has('sock1')).toBe(false);
    });
  });

  describe('handleDisconnect', () => {
    it('limpa estado do usuário e remove participante da sala', async () => {
      const socket = makeSocket();
      (gateway as any).userMap.set('sock1', 'user-1');
      (gateway as any).messageTimestamps.set('user-1', [Date.now()]);
      (gateway as any).lastMessage.set('user-1', {
        content: 'oi',
        time: Date.now(),
      });
      addParticipant('r1', makeParticipant({ isHost: true }));

      gateway.handleDisconnect(socket);

      expect((gateway as any).userMap.has('sock1')).toBe(false);
      expect((gateway as any).messageTimestamps.has('user-1')).toBe(false);
      expect((gateway as any).lastMessage.has('user-1')).toBe(false);
      expect((gateway as any).roomParticipants.has('r1')).toBe(false);
      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith('participantList', []);
    });

    it('remove participante de múltiplas salas', async () => {
      const socket = makeSocket();
      (gateway as any).userMap.set('sock1', 'user-1');
      addParticipant('r1', makeParticipant());
      addParticipant('r2', makeParticipant());
      gateway.handleDisconnect(socket);
      expect((gateway as any).roomParticipants.has('r1')).toBe(false);
      expect((gateway as any).roomParticipants.has('r2')).toBe(false);
      expect(server.emit).toHaveBeenCalledTimes(2);
    });

    it('não faz broadcast quando usuário não está em nenhuma sala', async () => {
      const socket = makeSocket();
      (gateway as any).userMap.set('sock1', 'user-1');
      gateway.handleDisconnect(socket);
      expect(server.emit).not.toHaveBeenCalled();
      expect((gateway as any).userMap.has('sock1')).toBe(false);
    });

    it('mantém a sala quando o participante desconectado não está nela', async () => {
      const socket = makeSocket();
      (gateway as any).userMap.set('sock1', 'user-1');
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2' }),
      );
      gateway.handleDisconnect(socket);
      expect(server.emit).not.toHaveBeenCalled();
      expect((gateway as any).roomParticipants.has('r1')).toBe(true);
    });
  });

  describe('handleJoinRoom', () => {
    function authedSocket(overrides: Record<string, any> = {}) {
      const socket = makeSocket(overrides);
      (gateway as any).userMap.set(socket.id, 'user-1');
      return socket;
    }

    it('permite convidado com token válido entrar sem RoomVisit e sem histórico persistido', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      const guestToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const socket = makeSocket({
        id: 'gsock',
        handshake: { auth: { guestToken }, headers: {} },
      });
      await gateway.handleConnection(socket);

      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.roomService.touchActivity.mockResolvedValue(undefined);
      mocks.roomService.getQueueItems.mockResolvedValue([]);

      await gateway.handleJoinRoom(socket, { slug: 'abc' });

      expect(socket.join).toHaveBeenCalledWith('room:r1');
      expect(mocks.prisma.roomVisit.upsert).not.toHaveBeenCalled();
      expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith(
        'joinedRoom',
        expect.objectContaining({
          slug: 'abc',
          isHost: false,
          isGuest: true,
          guestName: 'Ana',
          resumeAtSec: 0,
        }),
      );
    });

    it('rejeita convidado com token válido para outra sala', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      const guestToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-1',
          name: 'Ana',
          roomId: 'other',
          slug: 'outra',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const socket = makeSocket({
        id: 'gsock2',
        handshake: { auth: { guestToken }, headers: {} },
      });
      await gateway.handleConnection(socket);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());

      await gateway.handleJoinRoom(socket, { slug: 'abc' });

      expect(socket.join).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith(
        'error',
        expect.objectContaining({
          message: 'Sessão de convidado inválida para esta sala.',
        }),
      );
    });

    it('rejeita conexão de convidado com token expirado ou adulterado', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      const expiredToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() - 1000,
        },
        secret,
      );
      const s1 = makeSocket({
        id: 'gsock-exp',
        handshake: { auth: { guestToken: expiredToken }, headers: {} },
      });
      await gateway.handleConnection(s1);
      expect(s1.disconnect).toHaveBeenCalled();

      const validToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const s2 = makeSocket({
        id: 'gsock-tampered',
        handshake: { auth: { guestToken: `${validToken}x` }, headers: {} },
      });
      await gateway.handleConnection(s2);
      expect(s2.disconnect).toHaveBeenCalled();
    });

    it('guest envia chat efêmero sem persistir nem checar suspensão, respeitando membership e rate limit', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      mocks.roomService.assertRoomAcceptsChat.mockResolvedValue(undefined);
      const guestToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-chat-1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const socket = makeSocket({
        id: 'gsock-chat',
        handshake: { auth: { guestToken }, headers: {} },
        rooms: new Set(),
      });
      await gateway.handleConnection(socket);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());

      // Sem membership na sala: não faz broadcast
      await gateway.handleMessage(socket, {
        slug: 'abc',
        content: 'oi sem sala',
      });
      expect(server.emit).not.toHaveBeenCalledWith(
        'newMessage',
        expect.anything(),
      );

      // Com membership: broadcast efêmero, sem DB/suspensão
      socket.rooms.add('room:r1');
      await gateway.handleMessage(socket, {
        slug: 'abc',
        content: 'oi galera',
      });
      expect(mocks.moderationService.isUserSuspended).not.toHaveBeenCalled();
      expect(mocks.roomService.createMessage).not.toHaveBeenCalled();
      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith(
        'newMessage',
        expect.objectContaining({
          roomId: 'r1',
          userId: 'guest-chat-1',
          content: 'oi galera',
          user: expect.objectContaining({ name: 'Ana', isGuest: true }),
        }),
      );

      // Rate limit (15/min): simula limite atingido
      const now = Date.now();
      (gateway as any).messageTimestamps.set(
        'guest-chat-1',
        Array.from({ length: 15 }, () => now),
      );
      server.emit.mockClear();
      await gateway.handleMessage(socket, { slug: 'abc', content: 'spam' });
      expect(server.emit).not.toHaveBeenCalledWith(
        'newMessage',
        expect.anything(),
      );
      expect(socket.emit).toHaveBeenCalledWith(
        'rateLimited',
        expect.objectContaining({
          message: 'Muitas mensagens. Aguarde um momento.',
        }),
      );
    });

    it('guest não executa ações de host (hostAction / playerSync / episodeEnded / saveProgress)', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      const guestToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-nohost',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const socket = makeSocket({
        id: 'gsock-nohost',
        handshake: { auth: { guestToken }, headers: {} },
        rooms: new Set(['room:r1']),
      });
      await gateway.handleConnection(socket);
      addParticipant('r1', {
        roomSlug: 'abc',
        userId: 'guest-nohost',
        socketId: 'gsock-nohost',
        userName: null,
        name: 'Ana',
        avatar: null,
        isHost: false,
        isGuest: true,
      });
      // Mesmo com sala destravada, guest não pode controlar reprodução nem avançar episódio
      (gateway as any).roomControlLocked.set('r1', false);

      try {
        await gateway.hostAction(socket, { slug: 'abc', action: 'next' });
        expect(mocks.roomService.advanceQueue).not.toHaveBeenCalled();

        gateway.handlePlayerSync(socket, {
          slug: 'abc',
          currentTime: 50,
          isPlaying: true,
          action: 'play',
        });
        expect(server.emit).not.toHaveBeenCalledWith(
          'playerSync',
          expect.anything(),
        );

        await gateway.handleEpisodeEnded(socket, {
          slug: 'abc',
          episodeNumber: 1,
        });
        expect(mocks.roomService.advanceQueue).not.toHaveBeenCalled();

        await gateway.handleSaveProgress(socket, {
          slug: 'abc',
          episodeNumber: 1,
          progressSec: 50,
        });
        expect(mocks.roomService.saveProgress).not.toHaveBeenCalled();
      } finally {
        (gateway as any).roomControlLocked.delete('r1');
      }
    });

    it('kick em convidado não chama roomBan.upsert e bloqueia reentrada em memória', async () => {
      const secret = 'guest-secret';
      mocks.roomService.getGuestSecret.mockReturnValue(secret);
      const guestToken = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'guest-kicked',
          name: 'Ana',
          roomId: 'r1',
          slug: 'abc',
          exp: Date.now() + 60_000,
        },
        secret,
      );
      const hostSocket = makeSocket({
        id: 'hsock-kick',
        rooms: new Set(['room:r1']),
      });
      (gateway as any).userMap.set('hsock-kick', 'user-1');
      addParticipant('r1', {
        roomSlug: 'abc',
        userId: 'user-1',
        socketId: 'hsock-kick',
        userName: 'host',
        name: 'Host',
        avatar: null,
        isHost: true,
      });
      addParticipant('r1', {
        roomSlug: 'abc',
        userId: 'guest-kicked',
        socketId: 'gsock-kicked',
        userName: null,
        name: 'Ana',
        avatar: null,
        isHost: false,
        isGuest: true,
      });
      const disconnectSockets = jest.fn();
      server.in = jest.fn().mockReturnValue({ disconnectSockets });
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());

      await gateway.hostAction(hostSocket, {
        slug: 'abc',
        action: 'kick',
        userId: 'guest-kicked',
      });

      expect(mocks.prisma.roomBan.upsert).not.toHaveBeenCalled();
      expect(server.to).toHaveBeenCalledWith('gsock-kicked');
      expect(server.emit).toHaveBeenCalledWith('removed');
      expect(disconnectSockets).toHaveBeenCalledWith(true);

      const guestSocket = makeSocket({
        id: 'gsock-rejoin',
        handshake: { auth: { guestToken }, headers: {} },
      });
      await gateway.handleConnection(guestSocket);
      await gateway.handleJoinRoom(guestSocket, { slug: 'abc' });
      expect(guestSocket.join).not.toHaveBeenCalled();
      expect(guestSocket.emit).toHaveBeenCalledWith('removed');
    });

    it('emite chatReaction para emoji permitido e ignora emoji inválido ou fora da sala', () => {
      const socket = makeSocket({
        id: 'rsock-1',
        rooms: new Set(['room:r1']),
      });
      (gateway as any).userMap.set('rsock-1', 'user-1');
      addParticipant('r1', {
        roomSlug: 'abc',
        userId: 'user-1',
        socketId: 'rsock-1',
        userName: 'alice',
        name: 'Alice',
        avatar: null,
        isHost: false,
      });

      gateway.handleChatReaction(socket, { slug: 'abc', emoji: '🔥' });
      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith(
        'chatReaction',
        expect.objectContaining({
          emoji: '🔥',
          userId: 'user-1',
          userName: 'alice',
        }),
      );

      server.emit.mockClear();
      gateway.handleChatReaction(socket, { slug: 'abc', emoji: '💣' });
      expect(server.emit).not.toHaveBeenCalled();

      const outsider = makeSocket({ id: 'rsock-out', rooms: new Set() });
      (gateway as any).userMap.set('rsock-out', 'user-2');
      gateway.handleChatReaction(outsider, { slug: 'abc', emoji: '🔥' });
      expect(server.emit).not.toHaveBeenCalled();

      const now = Date.now();
      (gateway as any).reactionTimestamps.set(
        'user-1',
        Array.from({ length: 30 }, () => now),
      );
      gateway.handleChatReaction(socket, { slug: 'abc', emoji: '🔥' });
      expect(socket.emit).toHaveBeenCalledWith(
        'rateLimited',
        expect.objectContaining({
          message: 'Muitas reações. Aguarde um momento.',
        }),
      );

      // Bucket isolado: reação não bloqueia se messageTimestamps estiver livre,
      // e messageTimestamps cheio não bloqueia chatReaction.
      (gateway as any).reactionTimestamps.clear();
      (gateway as any).messageTimestamps.set(
        'user-1',
        Array.from({ length: 15 }, () => now),
      );
      server.emit.mockClear();
      gateway.handleChatReaction(socket, { slug: 'abc', emoji: '👏' });
      expect(server.emit).toHaveBeenCalledWith(
        'chatReaction',
        expect.objectContaining({ emoji: '👏', userId: 'user-1' }),
      );

      // Socket não autenticado ou payload inválido são ignorados
      server.emit.mockClear();
      const unauth = makeSocket({
        id: 'rsock-unauth',
        rooms: new Set(['room:r1']),
      });
      gateway.handleChatReaction(unauth, { slug: 'abc', emoji: '🔥' });
      gateway.handleChatReaction(socket, { slug: null as any, emoji: '🔥' });
      gateway.handleChatReaction(socket, { slug: 'abc', emoji: 123 as any });
      expect(server.emit).not.toHaveBeenCalled();

      // Reconexão não zera rate limit de reações ainda dentro da janela de 60s
      (gateway as any).reactionTimestamps.set(
        'user-1',
        Array.from({ length: 30 }, () => now),
      );
      gateway.handleDisconnect(socket);
      expect((gateway as any).reactionTimestamps.get('user-1')).toHaveLength(
        30,
      );
    });

    it('ignora quando usuário não está autenticado', async () => {
      const socket = makeSocket();
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
    });

    it('ignora quando slug não é string', async () => {
      const socket = authedSocket();
      await gateway.handleJoinRoom(socket, { slug: null } as any);
      expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
    });

    it('entra na sala com sucesso como host', async () => {
      const socket = authedSocket();
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        userName: 'alice',
        avatar: 'a.png',
      });
      mocks.roomService.touchActivity.mockResolvedValue(undefined);

      await gateway.handleJoinRoom(socket, { slug: 'abc' });

      expect(socket.join).toHaveBeenCalledWith('room:r1');
      expect(mocks.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        select: expect.anything(),
      });
      expect(mocks.roomService.touchActivity).toHaveBeenCalledWith('r1');
      expect(socket.emit).toHaveBeenCalledWith(
        'joinedRoom',
        expect.objectContaining({
          roomId: 'r1',
          slug: 'abc',
          animeSlug: 'solo',
          episodeNumber: 1,
          isHost: true,
        }),
      );
      expect(server.emit).toHaveBeenCalledWith('participantList', [
        expect.objectContaining({ userId: 'user-1', isHost: true }),
      ]);
    });

    it('entra na sala mesmo sem usuário cadastrado no banco', async () => {
      const socket = authedSocket();
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.prisma.user.findUnique.mockResolvedValue(null);
      mocks.roomService.touchActivity.mockResolvedValue(undefined);
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(socket.emit).toHaveBeenCalledWith('joinedRoom', expect.anything());
      expect(server.emit).toHaveBeenCalledWith('participantList', [
        expect.objectContaining({ userName: null }),
      ]);
    });

    it('emite roomFull quando a sala está cheia', async () => {
      const socket = authedSocket();
      mocks.roomService.getRoomBySlug.mockResolvedValue(
        makeRoom({ maxParticipants: 1 }),
      );
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2' }),
      );
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(socket.emit).toHaveBeenCalledWith('roomFull', {
        message: 'Sala cheia.',
      });
      expect(socket.join).not.toHaveBeenCalled();
    });

    it('dois joins concorrentes não vendem mais vagas que o limite (F2)', async () => {
      mocks.roomService.getRoomBySlug.mockResolvedValue(
        makeRoom({ maxParticipants: 1, creatorId: 'creator-1' }),
      );
      mocks.prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'A',
        userName: 'a',
        avatar: null,
      });
      const s1 = authedSocket();
      const s2 = makeSocket({ id: 'sock2' });
      (gateway as any).userMap.set('sock2', 'user-2');

      await Promise.all([
        gateway.handleJoinRoom(s1, { slug: 'abc' }),
        gateway.handleJoinRoom(s2, { slug: 'abc' }),
      ]);

      const rejected = [s1, s2].filter((s) =>
        s.emit.mock.calls.some(([event]: [string]) => event === 'roomFull'),
      );
      expect(rejected).toHaveLength(1);
    });

    it('permite nova conexão de usuário já presente na sala', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        userName: 'alice',
        avatar: 'a.png',
      });
      addParticipant('r1', makeParticipant({ socketId: 'sock-old' }));
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(socket.join).toHaveBeenCalledWith('room:r1');
      expect(socket.emit).toHaveBeenCalledWith('joinedRoom', expect.anything());
    });

    it('emite erro quando a sala não é encontrada', async () => {
      const socket = authedSocket();
      mocks.roomService.getRoomBySlug.mockRejectedValue(
        new Error('sala não encontrada'),
      );
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(socket.emit).toHaveBeenCalledWith('error', {
        message: 'Sala não encontrada.',
      });
    });

    it('envia playerSync quando existe estado salvo e não toca atividade quando não é host', async () => {
      const socket = authedSocket();
      mocks.roomService.getRoomBySlug.mockResolvedValue(
        makeRoom({ creatorId: 'creator-1' }),
      );
      mocks.prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        userName: 'alice',
        avatar: 'a.png',
      });
      (gateway as any).playerState.set('r1', {
        currentTime: 10,
        isPlaying: false,
        updatedAt: Date.now(),
      });
      await gateway.handleJoinRoom(socket, { slug: 'abc' });
      expect(mocks.roomService.touchActivity).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith('playerSync', {
        currentTime: 10,
        isPlaying: false,
        origin: 'host',
      });
    });
  });

  describe('handleLeaveRoom', () => {
    it('sai da sala e remove o participante', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant());
      gateway.handleLeaveRoom(socket, { slug: 'abc' });
      expect(socket.leave).toHaveBeenCalledWith('room:r1');
      expect((gateway as any).roomParticipants.has('r1')).toBe(false);
      expect(server.emit).toHaveBeenCalledWith('participantList', []);
    });

    it('pausa o player quando o último host sai', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant({ isHost: true }));
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2' }),
      );
      (gateway as any).playerState.set('r1', {
        currentTime: 10,
        isPlaying: true,
        updatedAt: Date.now() - 5000,
      });

      gateway.handleLeaveRoom(socket, { slug: 'abc' });

      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith(
        'playerSync',
        expect.objectContaining({ isPlaying: false, origin: 'host-left' }),
      );
      expect(server.emit).toHaveBeenCalledWith('participantList', [
        expect.objectContaining({ userId: 'user-2' }),
      ]);
      expect((gateway as any).playerState.get('r1')).toEqual(
        expect.objectContaining({ isPlaying: false }),
      );
    });

    it('mantém o player rodando quando outro host permanece', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant({ isHost: true }));
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2', isHost: true }),
      );
      (gateway as any).playerState.set('r1', {
        currentTime: 10,
        isPlaying: true,
        updatedAt: Date.now(),
      });
      gateway.handleLeaveRoom(socket, { slug: 'abc' });
      expect(server.emit).not.toHaveBeenCalledWith(
        'playerSync',
        expect.anything(),
      );
    });

    it('não pausa quando o player não está tocando', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant({ isHost: true }));
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2' }),
      );
      (gateway as any).playerState.set('r1', {
        currentTime: 10,
        isPlaying: false,
        updatedAt: Date.now(),
      });
      gateway.handleLeaveRoom(socket, { slug: 'abc' });
      expect(server.emit).not.toHaveBeenCalledWith(
        'playerSync',
        expect.anything(),
      );
    });

    it('sai de múltiplas salas', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1', 'room:r2']) });
      addParticipant('r1', makeParticipant());
      addParticipant('r2', makeParticipant());
      gateway.handleLeaveRoom(socket, { slug: 'abc' });
      expect(socket.leave).toHaveBeenCalledTimes(2);
      expect(server.emit).toHaveBeenCalledTimes(2);
    });

    it('não faz nada quando não há salas', async () => {
      const socket = makeSocket();
      gateway.handleLeaveRoom(socket, { slug: 'abc' });
      expect(socket.leave).not.toHaveBeenCalled();
    });
  });

  describe('handleMessage', () => {
    function authedSocket(overrides: Record<string, any> = {}) {
      const socket = makeSocket(overrides);
      (gateway as any).userMap.set(socket.id, 'user-1');
      return socket;
    }

    it('ignora usuário não autenticado', async () => {
      const socket = makeSocket();
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(mocks.moderationService.isUserSuspended).not.toHaveBeenCalled();
    });

    it('ignora quando o conteúdo não é string', async () => {
      const socket = authedSocket();
      await gateway.handleMessage(socket, { slug: 'abc', content: 123 } as any);
      expect(mocks.moderationService.isUserSuspended).not.toHaveBeenCalled();
    });

    it('ignora quando o slug não é string', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleMessage(socket, { slug: null, content: 'oi' } as any);
      expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
    });

    it('emite erro quando usuário está suspenso', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(true);
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(socket.emit).toHaveBeenCalledWith('error', {
        message: 'Sua conta está suspensa.',
      });
    });

    it('emite rateLimited quando excede o limite de mensagens', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      (gateway as any).messageTimestamps.set(
        'user-1',
        Array(15).fill(Date.now()),
      );
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(socket.emit).toHaveBeenCalledWith('rateLimited', {
        message: 'Muitas mensagens. Aguarde um momento.',
      });
    });

    it('ignora mensagem em branco', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      await gateway.handleMessage(socket, { slug: 'abc', content: '   ' });
      expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it('emite duplicate para mensagem repetida', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      (gateway as any).lastMessage.set('user-1', {
        content: 'oi',
        time: Date.now(),
      });
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(socket.emit).toHaveBeenCalledWith('duplicate', {
        message: 'Mensagem duplicada.',
      });
    });

    it('envia mensagem com sucesso para a sala', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockResolvedValue(
        makeRoom({ creatorId: 'creator-1' }),
      );
      const message = {
        id: 'm1',
        content: 'oi',
        user: { id: 'user-1', name: 'Alice' },
      };
      mocks.roomService.createMessage.mockResolvedValue(message);
      mocks.roomService.touchActivity.mockResolvedValue(undefined);

      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });

      expect(mocks.roomService.createMessage).toHaveBeenCalledWith(
        'r1',
        'user-1',
        'oi',
      );
      expect(mocks.roomService.touchActivity).toHaveBeenCalledWith('r1');
      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith('newMessage', message);
    });

    it('não envia quando o cliente não está na sala', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(mocks.roomService.createMessage).not.toHaveBeenCalled();
    });

    it('não faz broadcast quando createMessage retorna null', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.roomService.createMessage.mockResolvedValue(null);
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(mocks.roomService.touchActivity).not.toHaveBeenCalled();
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('emite erro quando falha ao buscar a sala', async () => {
      const socket = authedSocket();
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockRejectedValue(new Error('boom'));
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(socket.emit).toHaveBeenCalledWith('error', {
        message: 'Falha ao enviar mensagem.',
      });
    });

    it('emite erro quando touchActivity falha', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      mocks.moderationService.isUserSuspended.mockResolvedValue(false);
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      mocks.roomService.createMessage.mockResolvedValue({ id: 'm1' });
      mocks.roomService.touchActivity.mockRejectedValue(new Error('db'));
      await gateway.handleMessage(socket, { slug: 'abc', content: 'oi' });
      expect(socket.emit).toHaveBeenCalledWith('error', {
        message: 'Falha ao enviar mensagem.',
      });
    });
  });

  describe('handleLoadHistory', () => {
    it('ignora quando slug não é string', async () => {
      const socket = makeSocket();
      await gateway.handleLoadHistory(socket, { slug: null } as any);
      expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
    });

    it('emite o histórico de mensagens', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      const messages = [{ id: 'm1', content: 'oi' }];
      mocks.roomService.getMessages.mockResolvedValue(messages);
      await gateway.handleLoadHistory(socket, { slug: 'abc' });
      expect(mocks.roomService.getMessages).toHaveBeenCalledWith('r1');
      expect(socket.emit).toHaveBeenCalledWith('messageHistory', messages);
    });

    it('não emite quando o cliente não está na sala', async () => {
      const socket = makeSocket();
      mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
      await gateway.handleLoadHistory(socket, { slug: 'abc' });
      expect(mocks.roomService.getMessages).not.toHaveBeenCalled();
    });

    it('emite erro quando a sala não é encontrada', async () => {
      const socket = makeSocket();
      mocks.roomService.getRoomBySlug.mockRejectedValue(
        new Error('sala não encontrada'),
      );
      await gateway.handleLoadHistory(socket, { slug: 'abc' });
      expect(socket.emit).toHaveBeenCalledWith('error', {
        message: 'Sala não encontrada.',
      });
    });
  });

  describe('handlePlayerSync', () => {
    function authedSocket(overrides: Record<string, any> = {}) {
      const socket = makeSocket(overrides);
      (gateway as any).userMap.set(socket.id, 'user-1');
      return socket;
    }

    it('ignora usuário não autenticado', async () => {
      const socket = makeSocket();
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: 10,
        isPlaying: true,
      });
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('ignora quando o slug não é string', async () => {
      const socket = authedSocket();
      gateway.handlePlayerSync(socket, {
        slug: null,
        currentTime: 10,
        isPlaying: true,
      } as any);
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('ignora dados de player inválidos', async () => {
      const socket = authedSocket();
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: -1,
        isPlaying: true,
      });
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('ignora quando isPlaying não é booleano', async () => {
      const socket = authedSocket();
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: 10,
        isPlaying: 'sim',
      } as any);
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('ignora quando o cliente não é membro da sala', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: 10,
        isPlaying: true,
      });
      expect(server.emit).not.toHaveBeenCalled();
    });

    it('ignora quando o cliente não é host', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant({ isHost: false }));
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: 10,
        isPlaying: true,
      });
      expect(server.emit).not.toHaveBeenCalled();
      expect((gateway as any).playerState.has('r1')).toBe(false);
    });

    it('sincroniza o player quando o host envia estado', async () => {
      const socket = authedSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant({ isHost: true }));
      gateway.handlePlayerSync(socket, {
        slug: 'abc',
        currentTime: 10,
        isPlaying: true,
      });
      expect((gateway as any).playerState.get('r1')).toEqual(
        expect.objectContaining({ currentTime: 10, isPlaying: true }),
      );
      expect(server.to).toHaveBeenCalledWith('room:r1');
      expect(server.emit).toHaveBeenCalledWith(
        'playerSync',
        expect.objectContaining({ isPlaying: true, origin: 'user-1' }),
      );
    });
  });

  describe('handleRequestSync', () => {
    it('ignora quando o slug não é string', async () => {
      const socket = makeSocket();
      gateway.handleRequestSync(socket, { slug: null } as any);
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it('ignora quando o cliente não é membro ou não está na sala', async () => {
      const socket = makeSocket();
      gateway.handleRequestSync(socket, { slug: 'abc' });
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it('envia playerSync quando existe estado salvo', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant());
      (gateway as any).playerState.set('r1', {
        currentTime: 5,
        isPlaying: true,
        updatedAt: Date.now() - 2000,
      });
      gateway.handleRequestSync(socket, { slug: 'abc' });
      expect(socket.emit).toHaveBeenCalledWith(
        'playerSync',
        expect.objectContaining({ isPlaying: true, origin: 'host' }),
      );
    });

    it('não envia quando não existe estado salvo', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant('r1', makeParticipant());
      gateway.handleRequestSync(socket, { slug: 'abc' });
      expect(socket.emit).not.toHaveBeenCalled();
    });
  });

  describe('handleGetParticipants', () => {
    it('ignora quando o slug não é string', async () => {
      const socket = makeSocket();
      gateway.handleGetParticipants(socket, { slug: null } as any);
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it('emite a lista de participantes únicos para o cliente', async () => {
      const socket = makeSocket({ rooms: new Set(['room:r1']) });
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock1', userId: 'user-1', isHost: true }),
      );
      addParticipant(
        'r1',
        makeParticipant({ socketId: 'sock2', userId: 'user-2' }),
      );
      addParticipant('r1', makeParticipant({ socketId: 'sock3' }));
      gateway.handleGetParticipants(socket, { slug: 'abc' });
      const emitted = (socket.emit as jest.Mock).mock.calls.find(
        (call) => call[0] === 'participantList',
      )?.[1] as Array<Record<string, unknown>>;
      expect(emitted).toHaveLength(2);
      expect(emitted.map((p) => p.userId)).toEqual(['user-1', 'user-2']);
      expect(emitted[0]).toEqual(expect.objectContaining({ isHost: false }));
    });

    it('não emite quando o cliente não é membro da sala', async () => {
      const socket = makeSocket();
      gateway.handleGetParticipants(socket, { slug: 'abc' });
      expect(socket.emit).not.toHaveBeenCalled();
    });
  });
  it('denies queue controls without host rights and emits permissionDenied', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant('r1', makeParticipant());
    await gateway.hostAction(socket, { slug: 'abc', action: 'next' });
    expect(mocks.roomService.getRoomBySlug).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith(
      'permissionDenied',
      expect.objectContaining({ action: 'next' }),
    );
  });
  it('persists host queue edits via RoomService and broadcasts queueUpdated', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant('r1', makeParticipant({ isHost: true }));
    mocks.roomService.addQueueItem.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 1,
      queue: [2, 3],
      queueItems: [],
      reason: 'add',
    });
    await gateway.hostAction(socket, {
      slug: 'abc',
      action: 'add',
      episode: 3,
    });
    expect(server.emit).toHaveBeenCalledWith(
      'queueUpdated',
      expect.objectContaining({ queue: [2, 3], reason: 'add' }),
    );
    expect(server.emit).toHaveBeenCalledWith('queueChanged', {
      queue: [2, 3],
      episodeNumber: 1,
      animeSlug: 'solo',
    });

    mocks.roomService.removeQueueItem.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 1,
      queue: [],
      queueItems: [],
      reason: 'remove',
    });
    await gateway.hostAction(socket, {
      slug: 'abc',
      action: 'remove',
      itemId: 'q2',
    });
    expect(server.emit).toHaveBeenCalledWith(
      'queueUpdated',
      expect.objectContaining({ queue: [], reason: 'remove' }),
    );

    mocks.roomService.advanceQueue.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 2,
      queue: [],
      queueItems: [],
      advanced: true,
      reason: 'next',
    });
    await gateway.hostAction(socket, { slug: 'abc', action: 'next' });
    expect(server.emit).toHaveBeenCalledWith(
      'queueUpdated',
      expect.objectContaining({ episodeNumber: 2, reason: 'next' }),
    );
  });
  it('rejeita playerSync e episodeEnded de não-host com permissionDenied', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r1']) });
    (gateway as any).userMap.set(socket.id, 'user-1');
    addParticipant('r1', makeParticipant({ isHost: false }));
    gateway.handlePlayerSync(socket, {
      slug: 'abc',
      currentTime: 42,
      isPlaying: true,
      action: 'seek',
    });
    expect(socket.emit).toHaveBeenCalledWith(
      'permissionDenied',
      expect.objectContaining({ action: 'seek' }),
    );
    await gateway.handleEpisodeEnded(socket, { slug: 'abc', episodeNumber: 1 });
    expect(socket.emit).toHaveBeenCalledWith(
      'permissionDenied',
      expect.objectContaining({ action: 'episodeEnded' }),
    );
  });
  it('avança fila automaticamente em episodeEnded quando emitido pelo host', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant('r1', makeParticipant({ isHost: true }));
    mocks.roomService.advanceQueue.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 2,
      queue: [3],
      queueItems: [],
      advanced: true,
      reason: 'auto-next',
    });
    await gateway.handleEpisodeEnded(socket, { slug: 'abc', episodeNumber: 1 });
    expect(server.emit).toHaveBeenCalledWith(
      'queueUpdated',
      expect.objectContaining({
        episodeNumber: 2,
        queue: [3],
        reason: 'auto-next',
      }),
    );
  });
  it('transfere host e atualiza participantes', async () => {
    const hostSocket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant('r1', makeParticipant({ isHost: true }));
    addParticipant(
      'r1',
      makeParticipant({ socketId: 'sock2', userId: 'user-2', isHost: false }),
    );
    mocks.roomService.transferHost.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      previousHostId: 'user-1',
      newHostId: 'user-2',
      host: { id: 'user-2', userName: 'bob', name: 'Bob', avatar: null },
    });
    await gateway.hostAction(hostSocket, {
      slug: 'abc',
      action: 'transferHost',
      userId: 'user-2',
    });
    expect(server.emit).toHaveBeenCalledWith(
      'hostChanged',
      expect.objectContaining({
        previousHostId: 'user-1',
        newHostId: 'user-2',
      }),
    );
    const listCall = server.emit.mock.calls.find(
      (call: [string, unknown]) => call[0] === 'participantList',
    );
    const list = listCall[1] as Array<{ userId: string; isHost: boolean }>;
    expect(list.find((p) => p.userId === 'user-2')?.isHost).toBe(true);
    expect(list.find((p) => p.userId === 'user-1')?.isHost).toBe(false);
  });
  it('emite inviteInvalid quando convite é rejeitado', async () => {
    const socket = makeSocket();
    (gateway as any).userMap.set(socket.id, 'guest');
    mocks.roomService.getRoomBySlug.mockResolvedValue(
      makeRoom({ isPublic: false }),
    );
    mocks.roomService.validateInviteAccess.mockReturnValue({
      allowed: false,
      reason: 'expired',
    });
    await gateway.handleJoinRoom(socket, {
      slug: 'abc',
      inviteToken: 'expired-tok',
    });
    expect(socket.emit).toHaveBeenCalledWith(
      'inviteInvalid',
      expect.objectContaining({ reason: 'expired' }),
    );
    expect(socket.join).not.toHaveBeenCalled();
  });
  it('disconnects only the targeted guest', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant('r1', makeParticipant({ isHost: true }));
    addParticipant('r1', makeParticipant({ socketId: 'guest', userId: 'e' }));
    mocks.roomService.getRoomBySlug.mockResolvedValue(makeRoom());
    server.in = jest.fn().mockReturnThis();
    server.disconnectSockets = jest.fn();
    await gateway.hostAction(socket, {
      slug: 'abc',
      action: 'kick',
      userId: 'e',
    });
    expect(mocks.prisma.roomBan.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { roomId_userId: { roomId: 'r1', userId: 'e' } },
      }),
    );
    expect(server.in).toHaveBeenCalledWith('guest');
    expect(server.disconnectSockets).toHaveBeenCalledWith(true);
  });
  it('rejects join when user has an active room ban', async () => {
    const socket = makeSocket();
    (gateway as any).userMap.set(socket.id, 'u-banned');
    mocks.roomService.getRoomBySlug.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      creatorId: 'host',
      maxParticipants: 20,
    });
    mocks.roomService.validateInviteAccess.mockReturnValue({ allowed: true });
    mocks.prisma.roomBan.findUnique.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 60_000),
    });
    await gateway.handleJoinRoom(socket, { slug: 'abc' });
    expect(socket.emit).toHaveBeenCalledWith('removed');
    expect(socket.join).not.toHaveBeenCalled();
  });
  it('allows join when room ban has expired', async () => {
    const socket = makeSocket();
    (gateway as any).userMap.set(socket.id, 'u-expired');
    mocks.roomService.getRoomBySlug.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      creatorId: 'host',
      maxParticipants: 20,
    });
    mocks.roomService.validateInviteAccess.mockReturnValue({ allowed: true });
    mocks.prisma.roomBan.findUnique.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() - 60_000),
    });
    mocks.prisma.user.findUnique.mockResolvedValue({
      id: 'u-expired',
      name: 'User',
      userName: 'user',
      avatar: null,
    });
    await gateway.handleJoinRoom(socket, { slug: 'abc' });
    expect(socket.join).toHaveBeenCalledWith('room:r1');
  });

  it('permite playerSync e episodeEnded de não-host quando controlLocked é false', async () => {
    const guestSocket = makeSocket({ rooms: new Set(['room:r1']) });
    (gateway as any).userMap.set(guestSocket.id, 'guest-1');
    addParticipant(
      'r1',
      makeParticipant({
        socketId: guestSocket.id,
        userId: 'guest-1',
        isHost: false,
      }),
    );
    gateway.emitRoomLockChanged({
      roomId: 'r1',
      slug: 'abc',
      controlLocked: false,
    });

    gateway.handlePlayerSync(guestSocket, {
      slug: 'abc',
      currentTime: 30,
      isPlaying: true,
      action: 'play',
    });
    expect(server.emit).toHaveBeenCalledWith('playerSync', {
      currentTime: 30,
      isPlaying: true,
      origin: 'guest-1',
    });

    mocks.roomService.advanceQueue.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 2,
      queue: [],
      queueItems: [],
      advanced: true,
    });
    await gateway.handleEpisodeEnded(guestSocket, { slug: 'abc' });
    expect(mocks.roomService.advanceQueue).toHaveBeenCalledWith(
      'guest-1',
      'abc',
      expect.objectContaining({
        reason: 'auto-next',
        allowWhenUnlocked: true,
      }),
    );
  });

  it('hostAction remove fallback filtra apenas itens PENDING', async () => {
    const hostSocket = makeSocket({ rooms: new Set(['room:r1']) });
    addParticipant(
      'r1',
      makeParticipant({
        socketId: hostSocket.id,
        userId: 'host-1',
        isHost: true,
      }),
    );
    mocks.roomService.getQueueItems.mockResolvedValue([
      { id: 'q-playing', episodeNumber: 2, status: 'PLAYING' },
      { id: 'q-pending', episodeNumber: 2, status: 'PENDING' },
    ]);
    mocks.roomService.removeQueueItem.mockResolvedValue({
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 2,
      queue: [],
      queueItems: [],
      reason: 'remove',
    });
    await gateway.hostAction(hostSocket, {
      slug: 'abc',
      action: 'remove',
      episode: 2,
    });
    expect(mocks.roomService.removeQueueItem).toHaveBeenCalledWith(
      'host-1',
      'abc',
      'q-pending',
    );
  });

  it('joinedRoom emite resumeAtSec 0 quando RoomVisit.episodeNumber difere do episódio atual', async () => {
    const socket = makeSocket();
    (gateway as any).userMap.set(socket.id, 'u-resume');
    mocks.roomService.getRoomBySlug.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      creatorId: 'host',
      episodeNumber: 3,
      animeSlug: 'solo',
      maxParticipants: 20,
      controlLocked: true,
    });
    mocks.roomService.validateInviteAccess.mockReturnValue({ allowed: true });
    mocks.prisma.roomBan.findUnique.mockResolvedValueOnce(null);
    mocks.prisma.user.findUnique.mockResolvedValue({
      id: 'u-resume',
      name: 'User',
      userName: 'user',
      avatar: null,
    });
    mocks.prisma.roomVisit.upsert.mockResolvedValueOnce({
      episodeNumber: 2,
      progressSec: 180,
    });
    await gateway.handleJoinRoom(socket, { slug: 'abc' });
    expect(socket.emit).toHaveBeenCalledWith(
      'joinedRoom',
      expect.objectContaining({ episodeNumber: 3, resumeAtSec: 0 }),
    );
  });

  it('sendMessage bloqueia envio quando a sala está ENDED', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r-ended']) });
    (gateway as any).userMap.set(socket.id, 'u-1');
    mocks.moderationService.isUserSuspended.mockResolvedValueOnce(false);
    mocks.roomService.getRoomBySlug.mockResolvedValueOnce({
      id: 'r-ended',
      slug: 'ended-room',
      status: 'ENDED',
      endedAt: new Date(),
    });
    await gateway.handleMessage(socket, {
      slug: 'ended-room',
      content: 'olá',
    });
    expect(mocks.roomService.createMessage).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith(
      'roomEnded',
      expect.objectContaining({ slug: 'ended-room' }),
    );
  });

  it('handleSaveProgress atualiza lastActivityAt via touchActivity', async () => {
    const socket = makeSocket({ rooms: new Set(['room:r-active']) });
    (gateway as any).userMap.set(socket.id, 'u-prog');
    (gateway as any).roomParticipants.set(
      'r-active',
      new Map([
        [
          socket.id,
          makeParticipant({
            roomSlug: 'active-room',
            userId: 'u-prog',
            socketId: socket.id,
          }),
        ],
      ]),
    );
    await gateway.handleSaveProgress(socket, {
      slug: 'active-room',
      episodeNumber: 1,
      progressSec: 120,
    });
    expect(mocks.roomService.saveProgress).toHaveBeenCalled();
    expect(mocks.roomService.touchActivity).toHaveBeenCalledWith('r-active');
  });

  it('extractToken ancora access_token e faz decodeURIComponent seguro', () => {
    const fakeOnly = makeSocket({
      handshake: { headers: { cookie: 'fake_access_token=bad' }, auth: {} },
    });
    expect((gateway as any).extractToken(fakeOnly)).toBeNull();

    const encoded = makeSocket({
      handshake: {
        headers: { cookie: 'theme=dark; access_token=tok%2E123; other=1' },
        auth: {},
      },
    });
    expect((gateway as any).extractToken(encoded)).toBe('tok.123');
  });
});

import { RoomController } from './room.controller';

describe('RoomController', () => {
  let controller: RoomController;
  const mockRoomService = {
    lobby: jest.fn(),
    getUserHistory: jest.fn(),
    createRoom: jest.fn(),
    getRoomBySlug: jest.fn(),
    getRoomDetails: jest.fn(),
    updateSchedule: jest.fn(),
    startRoom: jest.fn(),
    endRoom: jest.fn(),
    generateInvite: jest.fn(),
    revokeInvite: jest.fn(),
    updateVisibility: jest.fn(),
    toggleLock: jest.fn(),
    transferHost: jest.fn(),
    assertCanAccessRoom: jest.fn(),
    getGuestSecret: jest.fn(),
    getQueueItems: jest.fn(),
    addQueueItem: jest.fn(),
    reorderQueue: jest.fn(),
    advanceQueue: jest.fn(),
    removeQueueItem: jest.fn(),
    saveProgress: jest.fn(),
    getMessages: jest.fn(),
    deleteRoom: jest.fn(),
  };
  const mockRoomGateway = {
    emitRoomStatusChanged: jest.fn(),
    emitQueueUpdated: jest.fn(),
    emitRoomLockChanged: jest.fn(),
    emitHostChanged: jest.fn(),
  };

  const req = (userId = 'user-1') => ({ user: { id: userId } }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new RoomController(
      mockRoomService as any,
      mockRoomGateway as any,
    );
  });

  it('filtra lobby por animeSlug quando informado', async () => {
    mockRoomService.lobby.mockResolvedValue({ rooms: [], recent: [] });
    await controller.lobby(req(), 'solo-leveling');
    expect(mockRoomService.lobby).toHaveBeenCalledWith(
      'user-1',
      'solo-leveling',
    );
  });

  it('cria sala com sucesso', async () => {
    const dto = { animeSlug: 'solo', episodeNumber: 1 };
    mockRoomService.createRoom.mockResolvedValue({ id: 'r1', slug: 'abc' });
    const result = await controller.create(req(), dto);
    expect(result).toEqual({ id: 'r1', slug: 'abc' });
    expect(mockRoomService.createRoom).toHaveBeenCalledWith('user-1', dto);
  });

  it('busca detalhes da sala validando convite opcional', async () => {
    mockRoomService.getRoomDetails.mockResolvedValue({ id: 'r1', slug: 'abc' });
    const result = await controller.getBySlug('abc', req(), 'tok');
    expect(result).toEqual({ id: 'r1', slug: 'abc' });
    expect(mockRoomService.getRoomDetails).toHaveBeenCalledWith(
      'abc',
      'user-1',
      'tok',
    );
  });

  it('emite roomStatusChanged ao iniciar sala agendada', async () => {
    mockRoomService.startRoom.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      previousStatus: 'SCHEDULED',
      status: 'LIVE',
      startedAt: '2026-12-24T04:00:00.000Z',
    });
    await controller.start(req(), 'abc');
    expect(mockRoomGateway.emitRoomStatusChanged).toHaveBeenCalledWith({
      roomId: 'r1',
      slug: 'abc',
      previousStatus: 'SCHEDULED',
      status: 'LIVE',
      startedAt: '2026-12-24T04:00:00.000Z',
    });
  });

  it('emite hostChanged ao transferir host', async () => {
    const payload = {
      roomId: 'r1',
      slug: 'abc',
      previousHostId: 'user-1',
      newHostId: 'user-2',
      host: { id: 'user-2', userName: 'bob', name: 'Bob', avatar: null },
    };
    mockRoomService.transferHost.mockResolvedValue(payload);
    await controller.transferHost(req(), 'abc', { targetUserId: 'user-2' });
    expect(mockRoomGateway.emitHostChanged).toHaveBeenCalledWith(payload);
  });

  it('retorna mensagens da sala verificando acesso', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({ id: 'r1' });
    mockRoomService.getMessages.mockResolvedValue([{ content: 'hi' }]);
    const result = await controller.getMessages('abc', req(), 'inv');
    expect(result).toEqual([{ content: 'hi' }]);
    expect(mockRoomService.assertCanAccessRoom).toHaveBeenCalledWith(
      { id: 'r1' },
      'user-1',
      'inv',
    );
    expect(mockRoomService.getMessages).toHaveBeenCalledWith('r1');
  });

  it('salva progresso passando invite opcional para validação de acesso', async () => {
    mockRoomService.saveProgress.mockResolvedValue({ progressSec: 42 });
    const result = await controller.saveProgress(
      req(),
      'abc',
      { episodeNumber: 2, progressSec: 42 },
      'inv-tok',
    );
    expect(result).toEqual({ progressSec: 42 });
    expect(mockRoomService.saveProgress).toHaveBeenCalledWith(
      'user-1',
      'abc',
      2,
      42,
      { inviteToken: 'inv-tok' },
    );
  });

  it('cria sessão de convidado para sala válida e retorna token', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      expiresAt: new Date(Date.now() + 60_000),
    });
    mockRoomService.assertCanAccessRoom.mockReturnValue(undefined);
    mockRoomService.getGuestSecret.mockReturnValue('secret');
    const result = await controller.joinAsGuest('abc', {
      nickname: 'Ana',
      inviteToken: 'inv',
    });
    expect(mockRoomService.getRoomBySlug).toHaveBeenCalledWith('abc', {
      allowEnded: false,
    });
    expect(mockRoomService.assertCanAccessRoom).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1' }),
      undefined,
      'inv',
    );
    expect(result.guest.name).toBe('Ana');
    expect(result.guest.id).toMatch(/^guest-/);
    expect(result.guest.isGuest).toBe(true);
    expect(typeof result.guestToken).toBe('string');
    expect(result.expiresInMs).toBeGreaterThan(0);
  });

  it('bloqueia convidado quando sala privada sem convite válido', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      expiresAt: new Date(Date.now() + 60_000),
    });
    mockRoomService.assertCanAccessRoom.mockImplementationOnce(() => {
      throw Object.assign(new Error('Convite obrigatório'), { status: 403 });
    });
    await expect(
      controller.joinAsGuest('abc', { nickname: 'Ana' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('aplica rate limit no ingresso de convidado (10/min)', () => {
    const limits = Reflect.getMetadata(
      'THROTTLER:LIMITdefault',
      RoomController.prototype.joinAsGuest,
    );
    const ttl = Reflect.getMetadata(
      'THROTTLER:TTLdefault',
      RoomController.prototype.joinAsGuest,
    );
    // Nest Throttler v6 stores metadata as functions/values depending on version; accept configured numeric values.
    const limitValue = typeof limits === 'function' ? limits() : limits;
    const ttlValue = typeof ttl === 'function' ? ttl() : ttl;
    expect(limitValue).toBe(10);
    expect(ttlValue).toBe(60000);
  });

  it('deleta sala', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({ id: 'r1' });
    mockRoomService.deleteRoom.mockResolvedValue({ deleted: true });
    const result = await controller.delete(req(), 'abc');
    expect(result).toEqual({ deleted: true });
    expect(mockRoomService.deleteRoom).toHaveBeenCalledWith('user-1', 'r1');
  });

  it('retorna lobby e histórico com parse de limit', async () => {
    mockRoomService.lobby.mockResolvedValue({ rooms: [], recent: [] });
    await controller.lobby(req('u1'));
    expect(mockRoomService.lobby).toHaveBeenCalledWith('u1', undefined);

    mockRoomService.getUserHistory.mockResolvedValue([]);
    await controller.history(req('u1'), '5');
    expect(mockRoomService.getUserHistory).toHaveBeenCalledWith('u1', 5);
    await controller.history(req('u1'), 'abc');
    expect(mockRoomService.getUserHistory).toHaveBeenCalledWith('u1', 10);
  });

  it('atualiza schedule emitindo roomStatusChanged quando status muda', async () => {
    mockRoomService.updateSchedule.mockResolvedValue({
      previousStatus: 'SCHEDULED',
      room: { id: 'r1', slug: 'abc', status: 'LIVE' },
    });
    const result = await controller.updateSchedule(req(), 'abc', {
      startNow: true,
    });
    expect(result.status).toBe('LIVE');
    expect(mockRoomGateway.emitRoomStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        roomId: 'r1',
        slug: 'abc',
        previousStatus: 'SCHEDULED',
        status: 'LIVE',
      }),
    );
  });

  it('encerra sala emitindo roomStatusChanged ENDED', async () => {
    mockRoomService.endRoom.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      previousStatus: 'LIVE',
      status: 'ENDED',
      endedAt: '2026-12-24T05:00:00.000Z',
    });
    await controller.end(req(), 'abc');
    expect(mockRoomGateway.emitRoomStatusChanged).toHaveBeenCalledWith({
      roomId: 'r1',
      slug: 'abc',
      previousStatus: 'LIVE',
      status: 'ENDED',
      endedAt: '2026-12-24T05:00:00.000Z',
    });
  });

  it('gerencia convite, visibilidade e lock', async () => {
    mockRoomService.generateInvite.mockResolvedValue({ token: 't' });
    await controller.createInvite(req(), 'abc', { ttlHours: 12 });
    expect(mockRoomService.generateInvite).toHaveBeenCalledWith(
      'user-1',
      'abc',
      12,
    );

    mockRoomService.revokeInvite.mockResolvedValue({ revoked: true });
    await controller.revokeInvite(req(), 'abc');
    expect(mockRoomService.revokeInvite).toHaveBeenCalledWith('user-1', 'abc');

    mockRoomService.updateVisibility.mockResolvedValue({ isPublic: true });
    await controller.updateVisibility(req(), 'abc', { isPublic: true });
    expect(mockRoomService.updateVisibility).toHaveBeenCalledWith(
      'user-1',
      'abc',
      true,
    );

    mockRoomService.toggleLock.mockResolvedValue({
      id: 'r1',
      slug: 'abc',
      controlLocked: false,
    });
    await controller.toggleLock(req(), 'abc', { locked: false });
    expect(mockRoomGateway.emitRoomLockChanged).toHaveBeenCalledWith({
      roomId: 'r1',
      slug: 'abc',
      controlLocked: false,
    });
  });

  it('gerencia endpoints de fila (get, add, reorder, next, remove)', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({ id: 'r1' });
    mockRoomService.getQueueItems.mockResolvedValue([]);
    await controller.getQueue('abc', req(), 'inv');
    expect(mockRoomService.assertCanAccessRoom).toHaveBeenCalledWith(
      { id: 'r1' },
      'user-1',
      'inv',
    );

    const queueEvent = {
      roomId: 'r1',
      slug: 'abc',
      animeSlug: 'solo',
      episodeNumber: 2,
      queue: [],
      queueItems: [],
    };
    mockRoomService.addQueueItem.mockResolvedValue(queueEvent);
    await controller.addQueueItem(req(), 'abc', { episodeNumber: 2 });
    expect(mockRoomGateway.emitQueueUpdated).toHaveBeenCalledWith(queueEvent);

    mockRoomService.reorderQueue.mockResolvedValue(queueEvent);
    await controller.reorderQueue(req(), 'abc', { orderedIds: ['q1'] });
    expect(mockRoomGateway.emitQueueUpdated).toHaveBeenCalledWith(queueEvent);

    mockRoomService.advanceQueue.mockResolvedValue({
      ...queueEvent,
      advanced: true,
    });
    await controller.advanceQueue(req(), 'abc', { skipped: true });
    expect(mockRoomGateway.emitQueueUpdated).toHaveBeenCalledWith({
      ...queueEvent,
      reason: 'next',
    });

    mockRoomService.removeQueueItem.mockResolvedValue(queueEvent);
    await controller.removeQueueItem(req(), 'abc', 'q1');
    expect(mockRoomGateway.emitQueueUpdated).toHaveBeenCalledWith(queueEvent);
  });
});

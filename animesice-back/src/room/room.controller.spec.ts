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

  it('deleta sala', async () => {
    mockRoomService.getRoomBySlug.mockResolvedValue({ id: 'r1' });
    mockRoomService.deleteRoom.mockResolvedValue({ deleted: true });
    const result = await controller.delete(req(), 'abc');
    expect(result).toEqual({ deleted: true });
    expect(mockRoomService.deleteRoom).toHaveBeenCalledWith('user-1', 'r1');
  });
});

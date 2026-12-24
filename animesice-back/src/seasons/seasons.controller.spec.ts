import { SeasonsController } from '@/seasons/seasons.controller';
import { SeasonsService } from '@/seasons/seasons.service';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';

describe('SeasonsController', () => {
  const mockService = {
    getPublicRules: jest.fn(),
    getActiveSeasonHighlight: jest.fn(),
    getUserLegacyHistory: jest.fn(),
    closeActiveSeason: jest.fn(),
  };

  let controller: SeasonsController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new SeasonsController(
      mockService as unknown as SeasonsService,
    );
  });

  it('returns public rules', () => {
    const rules = { actions: [] };
    mockService.getPublicRules.mockReturnValue(rules);
    expect(controller.getRules()).toBe(rules);
    expect(mockService.getPublicRules).toHaveBeenCalledTimes(1);
  });

  it('returns active season highlight for guest and authenticated user', async () => {
    mockService.getActiveSeasonHighlight.mockResolvedValue({ season: null });
    await controller.getActive({} as AuthenticatedRequest);
    expect(mockService.getActiveSeasonHighlight).toHaveBeenCalledWith(
      undefined,
    );

    await controller.getActive({
      user: { id: 'u1' },
    } as AuthenticatedRequest);
    expect(mockService.getActiveSeasonHighlight).toHaveBeenCalledWith('u1');
  });

  it('returns logged-in user legacy history', async () => {
    mockService.getUserLegacyHistory.mockResolvedValue({ userId: 'u1' });
    await controller.getMyLegacy({
      user: { id: 'u1' },
    } as AuthenticatedRequest);
    expect(mockService.getUserLegacyHistory).toHaveBeenCalledWith('u1', 'u1');
  });

  it('returns target user legacy history with requester id', async () => {
    mockService.getUserLegacyHistory.mockResolvedValue({ userId: 'u2' });
    await controller.getUserLegacy('u2', {
      user: { id: 'u1' },
    } as AuthenticatedRequest);
    expect(mockService.getUserLegacyHistory).toHaveBeenCalledWith('u2', 'u1');
  });

  it('closes active season as admin', async () => {
    mockService.closeActiveSeason.mockResolvedValue({ alreadyClosed: false });
    await controller.closeSeason(
      { user: { id: 'admin-1' } } as AuthenticatedRequest,
      {
        seasonCode: '2026-T4',
        nextSeasonCode: '2027-T1',
        nextSeasonName: '2027 T1',
        nextSeasonTheme: 'Nova',
      },
    );
    expect(mockService.closeActiveSeason).toHaveBeenCalledWith({
      seasonCode: '2026-T4',
      closedById: 'admin-1',
      nextSeasonCode: '2027-T1',
      nextSeasonName: '2027 T1',
      nextSeasonTheme: 'Nova',
    });
  });
});

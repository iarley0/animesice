import { BadRequestException } from '@nestjs/common';
import { quarter, ranking } from './ranking';
import { PrismaService } from '@/prisma/prisma.service';
import { CommunityService } from './community.service';
import { CommunityController } from './community.controller';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import type { NotificationService } from '@/notification/notification.service';

it('changes season at the UTC boundary', () => {
  expect(quarter(new Date('2026-03-31T23:59:59Z'))).toBe('2026-T1');
  expect(quarter(new Date('2026-04-01T00:00:00Z'))).toBe('2026-T2');
});
it('keeps personal rank outside the requested page and labels legacy badges', async () => {
  const db = {
    $queryRaw: jest
      .fn()
      .mockResolvedValueOnce(
        [0, 200, 500, 1100].map((xp, i) => ({
          id: String(i),
          xp,
          total: 4,
          position: i + 1,
        })),
      )
      .mockResolvedValueOnce([{ season: '2025-T1' }]),
    communityXpRule: { findMany: jest.fn().mockResolvedValue([{ points: 5 }]) },
  };
  const prisma = db as unknown as PrismaService;
  const controller = new CommunityController(
    new CommunityService(prisma, {} as NotificationService),
  );
  const result = await controller.ranking(
    { user: { id: '3' } } as AuthenticatedRequest,
    '2025-T1',
    '1',
    undefined,
    '3',
  );
  expect(result.totalPages).toBe(2);
  expect(result.progress).toMatchObject({
    level: 12,
    badge: 'Lendário',
    position: 4,
  });
  expect(result.data.map((row) => row.badge)).toEqual([
    'Cristal',
    'Safira',
    'Aurora',
  ]);
  expect(result.seasons).toContain('2025-T1');
  await expect(ranking(prisma, '2026-T5')).rejects.toThrow(BadRequestException);
});
it('only requests the current account’s submissions and merges by update time', async () => {
  const requests = jest.fn().mockResolvedValue([{ updatedAt: new Date(1) }]);
  const feedback = jest.fn().mockResolvedValue([{ updatedAt: new Date(2) }]);
  const service = new CommunityService(
    {
      animeRequest: { findMany: requests },
      siteFeedback: { findMany: feedback },
    } as unknown as PrismaService,
    {} as NotificationService,
  );
  const items = await new CommunityController(service).mine({
    user: { id: 'u' },
  } as AuthenticatedRequest);
  expect(items.map((i) => i.kind)).toEqual(['Feedback', 'Pedido']);
  for (const fn of [requests, feedback])
    expect(fn).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u' } }),
    );
});

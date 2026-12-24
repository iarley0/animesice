import { NotFoundException } from '@nestjs/common';
import { AnimeClubsService } from '@/anime-clubs/anime-clubs.service';

describe('AnimeClubsService', () => {
  const prisma = {
    animeClub: { findFirst: jest.fn() },
    animeClubDiscussionMessage: { findMany: jest.fn() },
  };
  const service = new AnimeClubsService(prisma as never, {} as never);

  beforeEach(() => jest.clearAllMocks());

  it('does not expose a future episode discussion', async () => {
    prisma.animeClub.findFirst.mockResolvedValue({
      id: 'club-1',
      sessions: [
        { episodeNumber: 4, scheduledAt: new Date(Date.now() + 60_000) },
      ],
    });
    await expect(service.discussion('clube-teste', 4)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.animeClubDiscussionMessage.findMany).not.toHaveBeenCalled();
  });

  it('keeps discussion queries scoped to the requested episode', async () => {
    prisma.animeClub.findFirst.mockResolvedValue({
      id: 'club-1',
      sessions: [
        { episodeNumber: 3, scheduledAt: new Date(Date.now() - 60_000) },
      ],
    });
    prisma.animeClubDiscussionMessage.findMany.mockResolvedValue([]);
    await service.discussion('clube-teste', 3);
    expect(prisma.animeClubDiscussionMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clubId: 'club-1', episodeNumber: 3 },
      }),
    );
  });
});

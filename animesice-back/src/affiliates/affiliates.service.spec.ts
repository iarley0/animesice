import { NotFoundException } from '@nestjs/common';
import { AffiliatePlacement, AffiliateProvider } from '@prisma/client';
import { AffiliatesService } from './affiliates.service';

function makePrisma() {
  return {
    affiliateOffer: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
      groupBy: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    anime: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
}

describe('AffiliatesService', () => {
  it('prioritizes specific anime offers before global fallback up to limit', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findMany
      .mockResolvedValueOnce([
        { id: 'spec-1', title: 'Specific', animeId: 'anime-1' },
      ])
      .mockResolvedValueOnce([
        { id: 'glob-1', title: 'Global', animeId: null },
      ]);

    const svc = new AffiliatesService(prisma as never);
    const result = await svc.getPublicOffers({
      placement: AffiliatePlacement.ANIME_DETAIL,
      animeId: 'anime-1',
      limit: 2,
    });

    expect(result.map((o) => o.id)).toEqual(['spec-1', 'glob-1']);
    expect(prisma.affiliateOffer.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          active: true,
          animeId: 'anime-1',
          placement: {
            in: [AffiliatePlacement.ANIME_DETAIL, AffiliatePlacement.GLOBAL],
          },
        },
        take: 2,
      }),
    );
    expect(prisma.affiliateOffer.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          active: true,
          animeId: null,
          placement: {
            in: [AffiliatePlacement.ANIME_DETAIL, AffiliatePlacement.GLOBAL],
          },
        },
        take: 1,
      }),
    );
  });

  it('tracks clicks atomically only when active', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.updateMany.mockResolvedValue({ count: 1 });

    const svc = new AffiliatesService(prisma as never);
    await svc.trackClick('offer-1');

    expect(prisma.affiliateOffer.updateMany).toHaveBeenCalledWith({
      where: { id: 'offer-1', active: true },
      data: { clickCount: { increment: 1 } },
    });
  });

  it('throws NotFoundException when creating with missing animeId', async () => {
    const prisma = makePrisma();
    prisma.anime.findUnique.mockResolvedValue(null);

    const svc = new AffiliatesService(prisma as never);
    await expect(
      svc.create({
        title: 'Manga Vol 1',
        url: 'https://amazon.com.br/dp/123',
        provider: AffiliateProvider.AMAZON,
        placement: AffiliatePlacement.ANIME_DETAIL,
        animeId: 'missing-id',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('disconnects animeId when updating to null (global fallback)', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findUnique.mockResolvedValue({ id: 'offer-1' });
    prisma.affiliateOffer.update.mockResolvedValue({
      id: 'offer-1',
      animeId: null,
    });

    const svc = new AffiliatesService(prisma as never);
    await svc.update('offer-1', { animeId: null });

    expect(prisma.affiliateOffer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'offer-1' },
        data: { anime: { disconnect: true } },
      }),
    );
  });
});

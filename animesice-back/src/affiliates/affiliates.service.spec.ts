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
      placement: AffiliatePlacement.CATALOG,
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
            in: [AffiliatePlacement.CATALOG, AffiliatePlacement.BOTH],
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
            in: [AffiliatePlacement.CATALOG, AffiliatePlacement.BOTH],
          },
        },
        take: 1,
      }),
    );
  });

  it('resolves animeSlug when animeId is omitted and falls back to global when not found', async () => {
    const prisma = makePrisma();
    prisma.anime.findUnique.mockResolvedValue(null);
    prisma.affiliateOffer.findMany.mockResolvedValueOnce([
      { id: 'glob-1', title: 'Global', animeId: null },
    ]);

    const svc = new AffiliatesService(prisma as never);
    const result = await svc.getPublicOffers({
      placement: AffiliatePlacement.MANGA_READER,
      animeSlug: 'unknown-slug',
      limit: 1,
    });

    expect(prisma.anime.findUnique).toHaveBeenCalledWith({
      where: { slug: 'unknown-slug' },
      select: { id: true },
    });
    expect(result.map((o) => o.id)).toEqual(['glob-1']);
  });

  it('does not query fallback when specific offers fill limit', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findMany.mockResolvedValueOnce([
      { id: 'spec-1', title: 'Specific', animeId: 'anime-1' },
    ]);

    const svc = new AffiliatesService(prisma as never);
    const result = await svc.getPublicOffers({
      animeId: 'anime-1',
      limit: 1,
    });

    expect(result).toHaveLength(1);
    expect(prisma.affiliateOffer.findMany).toHaveBeenCalledTimes(1);
  });

  it('tracks clicks atomically only when active', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.updateMany.mockResolvedValue({ count: 1 });

    const svc = new AffiliatesService(prisma as never);
    await svc.trackClick('offer-1');

    expect(prisma.affiliateOffer.updateMany).toHaveBeenCalledWith({
      where: { id: 'offer-1', active: true },
      data: { clicks: { increment: 1 } },
    });
  });

  it('lists admin offers with filters, search, sorting, and pageSize', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findMany.mockResolvedValue([{ id: 'o1' }]);
    prisma.affiliateOffer.count.mockResolvedValue(1);

    const svc = new AffiliatesService(prisma as never);
    const result = await svc.listAdmin({
      search: 'frieren',
      provider: AffiliateProvider.AMAZON,
      placement: AffiliatePlacement.CATALOG,
      active: true,
      sortBy: 'clicks',
      sortOrder: 'asc',
      page: 2,
      pageSize: 10,
    });

    expect(result.meta).toEqual({
      total: 1,
      page: 2,
      pageSize: 10,
      totalPages: 1,
    });
    expect(prisma.affiliateOffer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
      }),
    );
  });

  it('returns admin stats with exact AffiliateStatsDto fields', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(3);
    prisma.affiliateOffer.aggregate.mockResolvedValue({
      _sum: { clicks: 42 },
    });
    prisma.affiliateOffer.groupBy.mockResolvedValue([
      {
        provider: AffiliateProvider.AMAZON,
        _count: { id: 3 },
        _sum: { clicks: 30 },
      },
      {
        provider: AffiliateProvider.SHOPEE,
        _count: { id: 2 },
        _sum: { clicks: 12 },
      },
    ]);

    const svc = new AffiliatesService(prisma as never);
    const stats = await svc.getAdminStats();

    expect(stats).toEqual({
      total: 5,
      active: 3,
      inactive: 2,
      totalClicks: 42,
      byProvider: [
        { provider: AffiliateProvider.AMAZON, count: 3, clicks: 30 },
        { provider: AffiliateProvider.SHOPEE, count: 2, clicks: 12 },
      ],
    });
  });

  it('handles missing _sum/_count safely in getAdminStats', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    prisma.affiliateOffer.aggregate.mockResolvedValue({
      _sum: { clicks: null },
    });
    prisma.affiliateOffer.groupBy.mockResolvedValue([
      {
        provider: AffiliateProvider.AMAZON,
        _count: true,
        _sum: { clicks: null },
      },
    ]);

    const svc = new AffiliatesService(prisma as never);
    const stats = await svc.getAdminStats();

    expect(stats.totalClicks).toBe(0);
    expect(stats.byProvider).toEqual([
      { provider: AffiliateProvider.AMAZON, count: 0, clicks: 0 },
    ]);
  });

  it('creates an offer successfully when animeId exists', async () => {
    const prisma = makePrisma();
    prisma.anime.findUnique.mockResolvedValue({ id: 'anime-1' });
    prisma.affiliateOffer.create.mockResolvedValue({ id: 'new-1' });

    const svc = new AffiliatesService(prisma as never);
    const created = await svc.create({
      animeId: 'anime-1',
      provider: AffiliateProvider.AMAZON,
      placement: AffiliatePlacement.CATALOG,
      title: 'Mangá Vol 1',
      imageUrl: 'https://m.media-amazon.com/img.jpg',
      affiliateUrl: 'https://amazon.com.br/dp/123',
    });

    expect(created).toEqual({ id: 'new-1' });
  });

  it('throws NotFoundException when creating with missing animeId', async () => {
    const prisma = makePrisma();
    prisma.anime.findUnique.mockResolvedValue(null);

    const svc = new AffiliatesService(prisma as never);
    await expect(
      svc.create({
        title: 'Manga Vol 1',
        imageUrl: 'https://m.media-amazon.com/img.jpg',
        affiliateUrl: 'https://amazon.com.br/dp/123',
        provider: AffiliateProvider.AMAZON,
        placement: AffiliatePlacement.CATALOG,
        animeId: 'missing-id',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updates offer fields and disconnects animeId when set to null', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findUnique.mockResolvedValue({ id: 'offer-1' });
    prisma.affiliateOffer.update.mockResolvedValue({
      id: 'offer-1',
      animeId: null,
    });

    const svc = new AffiliatesService(prisma as never);
    await svc.update('offer-1', {
      provider: AffiliateProvider.SHOPEE,
      placement: AffiliatePlacement.BOTH,
      title: 'Novo título',
      subtitle: 'Sub',
      badge: 'Destaque',
      imageUrl: 'https://cf.shopee.com.br/img.jpg',
      affiliateUrl: 'https://shopee.com.br/item',
      priority: 5,
      active: false,
      animeId: null,
    });

    expect(prisma.affiliateOffer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'offer-1' },
        data: {
          provider: AffiliateProvider.SHOPEE,
          placement: AffiliatePlacement.BOTH,
          title: 'Novo título',
          subtitle: 'Sub',
          badge: 'Destaque',
          imageUrl: 'https://cf.shopee.com.br/img.jpg',
          affiliateUrl: 'https://shopee.com.br/item',
          priority: 5,
          active: false,
          anime: { disconnect: true },
        },
      }),
    );
  });

  it('connects animeId when updating to a valid anime', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findUnique.mockResolvedValue({ id: 'offer-1' });
    prisma.anime.findUnique.mockResolvedValue({ id: 'anime-2' });
    prisma.affiliateOffer.update.mockResolvedValue({ id: 'offer-1' });

    const svc = new AffiliatesService(prisma as never);
    await svc.update('offer-1', { animeId: 'anime-2' });

    expect(prisma.affiliateOffer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { anime: { connect: { id: 'anime-2' } } },
      }),
    );
  });

  it('throws NotFoundException when updating missing offer or missing anime', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findUnique.mockResolvedValueOnce(null);
    const svc = new AffiliatesService(prisma as never);
    await expect(svc.update('missing', { title: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    prisma.affiliateOffer.findUnique.mockResolvedValueOnce({ id: 'offer-1' });
    prisma.anime.findUnique.mockResolvedValueOnce(null);
    await expect(
      svc.update('offer-1', { animeId: 'missing-anime' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes an existing offer and throws NotFoundException if missing', async () => {
    const prisma = makePrisma();
    prisma.affiliateOffer.findUnique.mockResolvedValueOnce({ id: 'offer-1' });
    prisma.affiliateOffer.delete.mockResolvedValue({ id: 'offer-1' });
    const svc = new AffiliatesService(prisma as never);

    await svc.remove('offer-1');
    expect(prisma.affiliateOffer.delete).toHaveBeenCalledWith({
      where: { id: 'offer-1' },
    });

    prisma.affiliateOffer.findUnique.mockResolvedValueOnce(null);
    await expect(svc.remove('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

import { Injectable, NotFoundException } from '@nestjs/common';
import { AffiliatePlacement, Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import {
  AdminAffiliateListQueryDto,
  AffiliateStatsDto,
  CreateAffiliateOfferDto,
  PublicAffiliateQueryDto,
  UpdateAffiliateOfferDto,
} from './dto/affiliates.dto';

const ANIME_SUMMARY_SELECT = {
  id: true,
  title: true,
  slug: true,
} satisfies Prisma.AnimeSelect;

const PUBLIC_OFFER_SELECT = {
  id: true,
  animeId: true,
  provider: true,
  placement: true,
  title: true,
  subtitle: true,
  badge: true,
  imageUrl: true,
  affiliateUrl: true,
} satisfies Prisma.AffiliateOfferSelect;

const ADMIN_OFFER_SELECT = {
  id: true,
  animeId: true,
  provider: true,
  placement: true,
  title: true,
  subtitle: true,
  badge: true,
  imageUrl: true,
  affiliateUrl: true,
  priority: true,
  active: true,
  clicks: true,
  createdAt: true,
  updatedAt: true,
  anime: {
    select: ANIME_SUMMARY_SELECT,
  },
} satisfies Prisma.AffiliateOfferSelect;

@Injectable()
export class AffiliatesService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicOffers(query: PublicAffiliateQueryDto) {
    const limit = Math.min(Math.max(query.limit ?? 1, 1), 4);
    const placementFilter: Prisma.AffiliateOfferWhereInput = query.placement
      ? { placement: { in: [query.placement, AffiliatePlacement.BOTH] } }
      : {};

    let resolvedAnimeId = query.animeId ?? null;
    if (!resolvedAnimeId && query.animeSlug) {
      const anime = await this.prisma.anime.findUnique({
        where: { slug: query.animeSlug },
        select: { id: true },
      });
      resolvedAnimeId = anime?.id ?? null;
    }

    const orderBy: Prisma.AffiliateOfferOrderByWithRelationInput[] = [
      { priority: 'desc' },
      { createdAt: 'desc' },
    ];

    const results: Array<{
      id: string;
      animeId: string | null;
      provider: string;
      placement: string;
      title: string;
      subtitle: string | null;
      badge: string | null;
      imageUrl: string;
      affiliateUrl: string;
    }> = [];

    if (resolvedAnimeId) {
      const specific = await this.prisma.affiliateOffer.findMany({
        where: {
          active: true,
          animeId: resolvedAnimeId,
          ...placementFilter,
        },
        orderBy,
        take: limit,
        select: PUBLIC_OFFER_SELECT,
      });
      results.push(...specific);
    }

    const remaining = limit - results.length;
    if (remaining > 0) {
      const fallback = await this.prisma.affiliateOffer.findMany({
        where: {
          active: true,
          animeId: null,
          ...placementFilter,
        },
        orderBy,
        take: remaining,
        select: PUBLIC_OFFER_SELECT,
      });
      results.push(...fallback);
    }

    return results;
  }

  async trackClick(id: string): Promise<void> {
    await this.prisma.affiliateOffer.updateMany({
      where: {
        id,
        active: true,
      },
      data: {
        clicks: {
          increment: 1,
        },
      },
    });
  }

  async listAdmin(query: AdminAffiliateListQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const pageSize = Math.min(Math.max(query.pageSize ?? 20, 1), 50);
    const skip = (page - 1) * pageSize;

    const where: Prisma.AffiliateOfferWhereInput = {};
    if (query.provider) where.provider = query.provider;
    if (query.placement) where.placement = query.placement;
    if (query.active !== undefined) where.active = query.active;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { subtitle: { contains: query.search, mode: 'insensitive' } },
        {
          anime: {
            title: { contains: query.search, mode: 'insensitive' },
          },
        },
      ];
    }

    const sortBy = query.sortBy ?? 'priority';
    const sortOrder = query.sortOrder ?? 'desc';

    const orderBy: Prisma.AffiliateOfferOrderByWithRelationInput[] = [
      { [sortBy]: sortOrder },
      { createdAt: 'desc' },
    ];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.affiliateOffer.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        select: ADMIN_OFFER_SELECT,
      }),
      this.prisma.affiliateOffer.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async getAdminStats(): Promise<AffiliateStatsDto> {
    const [total, active, clicksAgg, byProvider] =
      await this.prisma.$transaction([
        this.prisma.affiliateOffer.count(),
        this.prisma.affiliateOffer.count({ where: { active: true } }),
        this.prisma.affiliateOffer.aggregate({
          _sum: { clicks: true },
        }),
        this.prisma.affiliateOffer.groupBy({
          by: ['provider'],
          _count: { id: true },
          _sum: { clicks: true },
          orderBy: { provider: 'asc' },
        }),
      ]);

    return {
      total,
      active,
      inactive: total - active,
      totalClicks: clicksAgg._sum.clicks ?? 0,
      byProvider: byProvider.map((entry) => ({
        provider: entry.provider,
        count:
          typeof entry._count === 'object' && entry._count
            ? (entry._count.id ?? 0)
            : 0,
        clicks: entry._sum?.clicks ?? 0,
      })),
    };
  }

  async create(dto: CreateAffiliateOfferDto) {
    if (dto.animeId) {
      const anime = await this.prisma.anime.findUnique({
        where: { id: dto.animeId },
        select: { id: true },
      });
      if (!anime) {
        throw new NotFoundException('Anime vinculado não encontrado.');
      }
    }

    return this.prisma.affiliateOffer.create({
      data: {
        animeId: dto.animeId ?? null,
        provider: dto.provider,
        placement: dto.placement ?? AffiliatePlacement.BOTH,
        title: dto.title,
        subtitle: dto.subtitle ?? null,
        badge: dto.badge ?? null,
        imageUrl: dto.imageUrl,
        affiliateUrl: dto.affiliateUrl,
        priority: dto.priority ?? 0,
        active: dto.active ?? true,
      },
      select: ADMIN_OFFER_SELECT,
    });
  }

  async update(id: string, dto: UpdateAffiliateOfferDto) {
    const existing = await this.prisma.affiliateOffer.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Oferta de afiliado não encontrada.');
    }

    if (dto.animeId) {
      const anime = await this.prisma.anime.findUnique({
        where: { id: dto.animeId },
        select: { id: true },
      });
      if (!anime) {
        throw new NotFoundException('Anime vinculado não encontrado.');
      }
    }

    const data: Prisma.AffiliateOfferUpdateInput = {};
    if (dto.provider !== undefined) data.provider = dto.provider;
    if (dto.placement !== undefined) data.placement = dto.placement;
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.subtitle !== undefined) data.subtitle = dto.subtitle;
    if (dto.badge !== undefined) data.badge = dto.badge;
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
    if (dto.affiliateUrl !== undefined) data.affiliateUrl = dto.affiliateUrl;
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.animeId !== undefined) {
      data.anime = dto.animeId
        ? { connect: { id: dto.animeId } }
        : { disconnect: true };
    }

    return this.prisma.affiliateOffer.update({
      where: { id },
      data,
      select: ADMIN_OFFER_SELECT,
    });
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.affiliateOffer.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Oferta de afiliado não encontrada.');
    }

    await this.prisma.affiliateOffer.delete({ where: { id } });
  }
}

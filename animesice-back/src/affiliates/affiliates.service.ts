import { Injectable, NotFoundException } from '@nestjs/common';
import { AffiliatePlacement, Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import {
  AdminAffiliateListQueryDto,
  CreateAffiliateOfferDto,
  PublicAffiliateQueryDto,
  UpdateAffiliateOfferDto,
} from './dto/affiliates.dto';

const ANIME_SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  coverImage: true,
} satisfies Prisma.AnimeSelect;

const PUBLIC_OFFER_SELECT = {
  id: true,
  title: true,
  description: true,
  url: true,
  imageUrl: true,
  provider: true,
  placement: true,
  ctaLabel: true,
  animeId: true,
} satisfies Prisma.AffiliateOfferSelect;

const ADMIN_OFFER_SELECT = {
  id: true,
  title: true,
  description: true,
  url: true,
  imageUrl: true,
  provider: true,
  placement: true,
  animeId: true,
  ctaLabel: true,
  active: true,
  priority: true,
  clickCount: true,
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
      ? { placement: { in: [query.placement, AffiliatePlacement.GLOBAL] } }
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
      title: string;
      description: string | null;
      url: string;
      imageUrl: string | null;
      provider: string;
      placement: string;
      ctaLabel: string | null;
      animeId: string | null;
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
        clickCount: {
          increment: 1,
        },
      },
    });
  }

  async listAdmin(query: AdminAffiliateListQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const skip = (page - 1) * limit;

    const where: Prisma.AffiliateOfferWhereInput = {};
    if (query.provider) where.provider = query.provider;
    if (query.placement) where.placement = query.placement;
    if (query.active !== undefined) where.active = query.active;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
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
        take: limit,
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
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getAdminStats() {
    const [total, active, clicksAgg, byProvider] =
      await this.prisma.$transaction([
        this.prisma.affiliateOffer.count(),
        this.prisma.affiliateOffer.count({ where: { active: true } }),
        this.prisma.affiliateOffer.aggregate({
          _sum: { clickCount: true },
        }),
        this.prisma.affiliateOffer.groupBy({
          by: ['provider'],
          _count: { id: true },
          _sum: { clickCount: true },
          orderBy: { provider: 'asc' },
        }),
      ]);

    return {
      total,
      active,
      inactive: total - active,
      totalClicks: clicksAgg._sum.clickCount ?? 0,
      byProvider: byProvider.map((entry) => ({
        provider: entry.provider,
        count:
          typeof entry._count === 'object' && entry._count
            ? (entry._count.id ?? 0)
            : 0,
        clicks: entry._sum?.clickCount ?? 0,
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
        title: dto.title,
        description: dto.description ?? null,
        url: dto.url,
        imageUrl: dto.imageUrl ?? null,
        provider: dto.provider,
        placement: dto.placement,
        animeId: dto.animeId ?? null,
        ctaLabel: dto.ctaLabel ?? null,
        active: dto.active ?? true,
        priority: dto.priority ?? 0,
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
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.url !== undefined) data.url = dto.url;
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
    if (dto.provider !== undefined) data.provider = dto.provider;
    if (dto.placement !== undefined) data.placement = dto.placement;
    if (dto.ctaLabel !== undefined) data.ctaLabel = dto.ctaLabel;
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.priority !== undefined) data.priority = dto.priority;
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

  async remove(id: string) {
    const existing = await this.prisma.affiliateOffer.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Oferta de afiliado não encontrada.');
    }

    await this.prisma.affiliateOffer.delete({ where: { id } });
    return { deleted: true, id };
  }
}

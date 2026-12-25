import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

type Season = 'verao' | 'outono' | 'inverno' | 'primavera';
type EventOption = { key: string; label: string };
type EventCategory = { key: string; label: string; options: EventOption[] };

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeCampaignHref(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || hasControlChar(trimmed)) return '';
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : '';
  } catch {
    return '';
  }
}

export function getSeasonalEventKey(now: Date): {
  season: Season;
  eventKey: string;
} {
  const month = now.getUTCMonth() + 1;
  const season: Season =
    month === 12 || month <= 2
      ? 'verao'
      : month <= 5
        ? 'outono'
        : month <= 8
          ? 'inverno'
          : 'primavera';
  const year = now.getUTCFullYear() + (month === 12 ? 1 : 0);
  return { season, eventKey: `${year}-${season}` };
}

function validCategories(value: unknown): EventCategory[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const item = record(raw);
    if (
      typeof item.key !== 'string' ||
      typeof item.label !== 'string' ||
      !Array.isArray(item.options)
    )
      return [];
    const options = item.options.flatMap((rawOption) => {
      const option = record(rawOption);
      return typeof option.key === 'string' && typeof option.label === 'string'
        ? [{ key: option.key, label: option.label }]
        : [];
    });
    return [{ key: item.key, label: item.label, options }];
  });
}

@Injectable()
export class SeasonalEventsService {
  constructor(private readonly prisma: PrismaService) {}

  async getCurrent(userId?: string) {
    const now = new Date();
    const { season, eventKey } = getSeasonalEventKey(now);
    const configRow = await this.prisma.gachaConfig.findUnique({
      where: { key: 'event-theme' },
      select: { value: true },
    });
    const root = record(configRow?.value);
    const seasonConfig = record(record(root.seasons)[season]);
    const categories = validCategories(seasonConfig.categories);
    const cosmeticKeys = Array.isArray(seasonConfig.rewardCosmeticKeys)
      ? seasonConfig.rewardCosmeticKeys.filter(
          (key): key is string => typeof key === 'string',
        )
      : [];
    const availableCosmetics = cosmeticKeys.length
      ? await this.prisma.gachaCardBack.findMany({
          where: { key: { in: cosmeticKeys }, status: 'PUBLISHED' },
          select: { key: true, name: true, type: true, previewUrl: true },
        })
      : [];
    const slugs = Array.isArray(seasonConfig.featuredListSlugs)
      ? seasonConfig.featuredListSlugs.filter(
          (slug): slug is string => typeof slug === 'string',
        )
      : [];
    const lists = slugs.length
      ? await this.prisma.communityList.findMany({
          where: { slug: { in: slugs }, isPublic: true },
          select: {
            slug: true,
            title: true,
            description: true,
            owner: { select: { userName: true } },
            _count: { select: { items: true } },
          },
        })
      : [];
    const votes = await this.prisma.seasonalEventVote.groupBy({
      by: ['category', 'optionKey'],
      where: { eventKey },
      _count: { _all: true },
    });
    const myVotes = userId
      ? await this.prisma.seasonalEventVote.findMany({
          where: { eventKey, userId },
          select: { category: true, optionKey: true },
        })
      : [];
    const unlocks = userId
      ? await this.prisma.seasonalCosmeticUnlock.findMany({
          where: { eventKey, userId },
          select: { cosmeticKey: true },
        })
      : [];
    const seasonCampaign = record(root.campaign);

    return {
      eventKey,
      season,
      title:
        typeof seasonConfig.title === 'string' ? seasonConfig.title : season,
      theme:
        typeof seasonConfig.theme === 'string'
          ? seasonConfig.theme
          : 'torii-night',
      featuredLists: slugs.flatMap((slug) => {
        const found = lists.find((list) => list.slug === slug);
        return found ? [found] : [];
      }),
      categories: categories.map((category) => ({
        ...category,
        votes: category.options.map((option) => ({
          ...option,
          count:
            votes.find(
              (vote) =>
                vote.category === category.key && vote.optionKey === option.key,
            )?._count._all ?? 0,
        })),
        myVote:
          myVotes.find((vote) => vote.category === category.key)?.optionKey ??
          null,
      })),
      availableCosmetics,
      unlockedCosmetics: unlocks.map((unlock) => unlock.cosmeticKey),
      campaign: {
        enabled: seasonCampaign.enabled === true,
        title:
          typeof seasonCampaign.title === 'string' ? seasonCampaign.title : '',
        description:
          typeof seasonCampaign.description === 'string'
            ? seasonCampaign.description
            : '',
        ctaLabel:
          typeof seasonCampaign.ctaLabel === 'string'
            ? seasonCampaign.ctaLabel
            : '',
        href: sanitizeCampaignHref(seasonCampaign.href),
        animeSlug:
          typeof seasonCampaign.animeSlug === 'string'
            ? seasonCampaign.animeSlug
            : '',
      },
    };
  }

  async vote(userId: string, categoryKey: string, optionKey: string) {
    const event = await this.getCurrent(userId);
    const category = event.categories.find((item) => item.key === categoryKey);
    if (
      !category ||
      !category.options.some((option) => option.key === optionKey)
    ) {
      throw new NotFoundException(
        'Categoria ou opção de votação não encontrada.',
      );
    }
    if (category.myVote)
      throw new ConflictException('Você já votou nesta categoria.');
    try {
      await this.prisma.seasonalEventVote.create({
        data: {
          eventKey: event.eventKey,
          category: categoryKey,
          optionKey,
          userId,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Você já votou nesta categoria.');
      }
      throw error;
    }
    const cosmeticKeys = event.availableCosmetics.map(
      (cosmetic) => cosmetic.key,
    );
    if (cosmeticKeys.length) {
      await this.prisma.seasonalCosmeticUnlock.createMany({
        data: cosmeticKeys.map((cosmeticKey) => ({
          eventKey: event.eventKey,
          cosmeticKey,
          userId,
        })),
        skipDuplicates: true,
      });
      for (const cosmeticKey of cosmeticKeys) {
        await this.prisma.user.updateMany({
          where: {
            id: userId,
            NOT: { gachaCosmetics: { has: cosmeticKey } },
          },
          data: { gachaCosmetics: { push: cosmeticKey } },
        });
      }
    }
    return this.getCurrent(userId);
  }
}

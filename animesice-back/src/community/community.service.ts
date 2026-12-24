import { NotificationService } from '@/notification/notification.service';
import { ranking } from './ranking';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { FeedbackStatus } from '@prisma/client';
import { SeasonsService } from '@/seasons/seasons.service';
import {
  CreateAnimeRequestDto,
  CreateSiteFeedbackDto,
} from '@/community/dto/community.dto';
import {
  isUserPaidVipActive,
  PUBLIC_VIP_USER_SELECT,
  readVipPerksConfig,
  serializePublicVipFields,
} from '@/vip/vip.entitlement';

function serializeRequestUser<
  T extends {
    id: string;
    name?: string | null;
    userName?: string | null;
    avatar?: string | null;
    vipTier?: string | null;
    vipExpiresAt?: Date | null;
    vipAccumulatedDays?: number | null;
    vipNameStyle?: string | null;
    vipAvatarFrame?: string | null;
  },
>(user: T | null | undefined) {
  if (!user) return user;
  const {
    vipTier,
    vipExpiresAt,
    vipAccumulatedDays,
    vipNameStyle,
    vipAvatarFrame,
    ...rest
  } = user;
  return {
    ...rest,
    ...serializePublicVipFields({
      vipTier,
      vipExpiresAt,
      vipAccumulatedDays,
      vipNameStyle,
      vipAvatarFrame,
    }),
  };
}

@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    @Optional() private readonly seasons?: SeasonsService,
  ) {}

  ranking(season?: string, page?: number, userId?: string, limit?: number) {
    return ranking(this.prisma, season, page, userId, limit);
  }

  // --- Anime Requests ---

  async createRequest(userId: string, dto: CreateAnimeRequestDto) {
    const existing = await this.prisma.animeRequest.findFirst({
      where: {
        title: { equals: dto.title, mode: 'insensitive' },
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException(
        'Este anime já foi solicitado. Vote na solicitação existente.',
      );
    }

    const isPaidVip = await isUserPaidVipActive(this.prisma, userId);
    const perks = isPaidVip ? await readVipPerksConfig(this.prisma) : null;
    const weight = isPaidVip && perks ? perks.animeRequestVoteWeight : 1;

    const request = await this.prisma.animeRequest.create({
      data: {
        userId,
        title: dto.title,
        alternativeTitle: dto.alternativeTitle,
        notes: dto.notes,
        isVipPriority: isPaidVip,
        voteCount: weight,
        votes: { create: { userId, weight } },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            userName: true,
            avatar: true,
            ...PUBLIC_VIP_USER_SELECT,
          },
        },
        _count: { select: { votes: true } },
      },
    });

    await this.prisma.animeRequest.update({
      where: { id: request.id },
      data: { voteCount: weight },
    });

    return {
      ...request,
      user: serializeRequestUser(request.user),
      isVipPriority: request.isVipPriority ?? isPaidVip,
      voteCount: weight,
      hasVoted: true,
    };
  }

  async listRequests(page = 1, limit = 20, status?: string, userId?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (page - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;

    const [requests, total] = await this.prisma.$transaction([
      this.prisma.animeRequest.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: [
          { voteCount: 'desc' },
          { isVipPriority: 'desc' },
          { createdAt: 'desc' },
        ],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              userName: true,
              avatar: true,
              ...PUBLIC_VIP_USER_SELECT,
            },
          },
          _count: { select: { votes: true } },
          votes: userId
            ? { where: { userId }, select: { userId: true } }
            : false,
        },
      }),
      this.prisma.animeRequest.count({ where }),
    ]);

    return {
      data: requests.map((r) => ({
        ...r,
        adminNote: undefined,
        isVipPriority: r.isVipPriority ?? false,
        user: serializeRequestUser(r.user),
        hasVoted: userId ? r.votes?.length > 0 : false,
        votes: undefined,
      })),
      meta: {
        total,
        page,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async voteRequest(requestId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const request = await tx.animeRequest.findUnique({
        where: { id: requestId },
        select: { id: true, userId: true },
      });
      if (!request) throw new NotFoundException('Solicitação não encontrada.');

      const where = { requestId_userId: { requestId, userId } };
      const existingVote = await tx.animeRequestVote.findUnique({ where });
      let delta: number;
      if (existingVote) {
        await tx.animeRequestVote.delete({ where });
        delta = existingVote.weight ?? 1;
      } else {
        const isPaidVip = await isUserPaidVipActive(tx, userId);
        const perks = isPaidVip ? await readVipPerksConfig(tx) : null;
        const weight = isPaidVip && perks ? perks.animeRequestVoteWeight : 1;
        await tx.animeRequestVote.create({
          data: { requestId, userId, weight },
        });
        delta = weight;
      }
      const requestWithCount = await tx.animeRequest.update({
        where: { id: requestId },
        data: {
          voteCount: existingVote ? { decrement: delta } : { increment: delta },
        },
        select: { voteCount: true },
      });
      return {
        voted: !existingVote,
        voteCount: requestWithCount.voteCount,
        isOwnRequest: request.userId === userId,
      };
    });

    if (result.voted && !result.isOwnRequest) {
      await this.seasons
        ?.awardXp({
          userId,
          action: 'AnimeRequestVote',
          source: requestId,
        })
        .catch(() => undefined);
    }

    return {
      voted: result.voted,
      voteCount: result.voteCount,
    };
  }

  async mine(userId: string) {
    const select = {
      id: true,
      title: true,
      status: true,
      adminNote: true,
      createdAt: true,
      updatedAt: true,
    };
    const [requests, feedback] = await Promise.all([
      this.prisma.animeRequest.findMany({ where: { userId }, select }),
      this.prisma.siteFeedback.findMany({ where: { userId }, select }),
    ]);
    return [
      ...requests.map((r) => ({ ...r, kind: 'Pedido' })),
      ...feedback.map((r) => ({ ...r, kind: 'Feedback' })),
    ].sort((a, b) => +b.updatedAt - +a.updatedAt);
  }
  async adminUpdateRequestStatus(
    requestId: string,
    status: FeedbackStatus,
    adminNote?: string,
  ) {
    const request = await this.prisma.animeRequest.findUnique({
      where: { id: requestId },
      select: { id: true, status: true },
    });

    if (!request) {
      throw new NotFoundException('Solicitação não encontrada.');
    }

    const updated = await this.prisma.animeRequest.update({
      where: { id: requestId },
      data: { status, adminNote },
      include: {
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
        _count: { select: { votes: true } },
      },
    });
    if (
      ['COMPLETED', 'RESOLVED'].includes(status) &&
      !['COMPLETED', 'RESOLVED'].includes(request.status)
    ) {
      await this.notifications
        .create({
          userId: updated.userId,
          type: 'REQUEST_FULFILLED',
          title: 'Seu pedido foi atendido',
          body: updated.title,
          linkUrl: '/configuracoes#submission-' + updated.id,
        })
        .catch(() => undefined);
      await this.seasons
        ?.awardXp({
          userId: updated.userId,
          action: 'AnimeRequestApproved',
          source: requestId,
        })
        .catch(() => undefined);
    }
    return updated;
  }

  // --- Site Feedback ---

  async createFeedback(userId: string, dto: CreateSiteFeedbackDto) {
    return this.prisma.siteFeedback.create({
      data: {
        userId,
        type: dto.type,
        title: dto.title,
        description: dto.description,
      },
      include: {
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
      },
    });
  }

  async listFeedback(page = 1, limit = 20, type?: string, status?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (page - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (type) where.type = type;
    if (status) where.status = status;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.siteFeedback.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: [{ upvotes: 'desc' }, { createdAt: 'desc' }],
        include: {
          user: {
            select: { id: true, name: true, userName: true, avatar: true },
          },
        },
      }),
      this.prisma.siteFeedback.count({ where }),
    ]);

    return {
      data: items.map((item) => ({ ...item, adminNote: undefined })),
      meta: {
        total,
        page,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async upvoteFeedback(userId: string, feedbackId: string) {
    return this.prisma.$transaction(async (tx) => {
      const feedback = await tx.siteFeedback.findUnique({
        where: { id: feedbackId },
        select: { id: true },
      });

      if (!feedback) {
        throw new NotFoundException('Feedback não encontrado.');
      }

      const removed = await tx.siteFeedbackUpvote.deleteMany({
        where: { userId, feedbackId },
      });

      if (removed.count > 0) {
        await tx.siteFeedback.update({
          where: { id: feedbackId },
          data: { upvotes: { decrement: 1 } },
        });
        return { upvoted: false };
      }

      const created = await tx.siteFeedbackUpvote.createMany({
        data: { userId, feedbackId },
        skipDuplicates: true,
      });

      if (created.count > 0) {
        await tx.siteFeedback.update({
          where: { id: feedbackId },
          data: { upvotes: { increment: 1 } },
        });
      }

      return { upvoted: true };
    });
  }

  async adminUpdateFeedbackStatus(
    feedbackId: string,
    status: FeedbackStatus,
    adminNote?: string,
  ) {
    const feedback = await this.prisma.siteFeedback.findUnique({
      where: { id: feedbackId },
      select: { id: true },
    });

    if (!feedback) {
      throw new NotFoundException('Feedback não encontrado.');
    }

    return this.prisma.siteFeedback.update({
      where: { id: feedbackId },
      data: { status, adminNote },
      include: {
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
      },
    });
  }
}

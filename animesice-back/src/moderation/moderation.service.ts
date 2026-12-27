import { hasActiveRestriction } from '@/common/moderation-state';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/notification/notification.service';
import {
  ReportStatus,
  ReportTargetType,
  ReportReason,
  ContentStatus,
  NotificationType,
} from '@prisma/client';
import {
  CreateReportDto,
  ResolveReportDto,
  ModerateUserDto,
} from '@/moderation/dto/moderation.dto';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  async createReport(reporterId: string, dto: CreateReportDto) {
    await this.validateTarget(dto.targetType, dto.targetId);

    return this.prisma.report.create({
      data: {
        reporterId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        reason: dto.reason,
        notes: dto.notes,
      },
      include: {
        reporter: { select: { id: true, name: true, userName: true } },
      },
    });
  }

  async listReports(
    page = 1,
    limit = 20,
    status?: string,
    targetType?: string,
    reason?: string,
  ) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (page - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (status) {
      if (!Object.values(ReportStatus).includes(status as ReportStatus)) {
        throw new BadRequestException('Status de denúncia inválido.');
      }
      where.status = status;
    }
    if (targetType) {
      if (
        !Object.values(ReportTargetType).includes(
          targetType as ReportTargetType,
        )
      ) {
        throw new BadRequestException('Tipo de alvo inválido.');
      }
      where.targetType = targetType;
    }
    if (reason) {
      if (!Object.values(ReportReason).includes(reason as ReportReason)) {
        throw new BadRequestException('Motivo de denúncia inválido.');
      }
      where.reason = reason;
    }

    const [reports, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          reporter: { select: { id: true, name: true, userName: true } },
          moderator: { select: { id: true, name: true, userName: true } },
        },
      }),
      this.prisma.report.count({ where }),
    ]);

    const episodeIds = reports
      .filter((r) => r.targetType === 'EPISODE')
      .map((r) => r.targetId);
    let episodeMap = new Map<
      string,
      { id: string; number: number; anime: { title: string; slug: string } }
    >();
    if (episodeIds.length > 0) {
      const episodes = await this.prisma.episode.findMany({
        where: { id: { in: episodeIds } },
        select: {
          id: true,
          number: true,
          anime: { select: { title: true, slug: true } },
        },
      });
      episodeMap = new Map(episodes.map((ep) => [ep.id, ep]));
    }

    const enriched = reports.map((r) =>
      r.targetType === 'EPISODE'
        ? { ...r, episode: episodeMap.get(r.targetId) ?? null }
        : r,
    );

    return {
      data: enriched,
      meta: {
        total,
        page,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async resolveReport(
    reportId: string,
    moderatorId: string,
    resolvedStatus: ReportStatus,
    dto: ResolveReportDto,
  ) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
    });

    if (!report) {
      throw new NotFoundException('Denúncia não encontrada.');
    }

    return this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: resolvedStatus,
        moderatorId,
        moderationNote: dto.moderationNote,
        resolvedAt: new Date(),
      },
      include: {
        reporter: { select: { id: true, name: true, userName: true } },
        moderator: { select: { id: true, name: true, userName: true } },
      },
    });
  }

  async moderateUser(
    targetUserId: string,
    moderatorId: string,
    dto: ModerateUserDto,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, userName: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const actionType = dto.actionType;
    const expiresAt = dto.hours
      ? new Date(Date.now() + dto.hours * 3600_000)
      : dto.actionType === 'WARN'
        ? null
        : null;

    const action = await this.prisma.moderationAction.create({
      data: {
        userId: targetUserId,
        actionType,
        reason: dto.reason,
        moderatorId,
        expiresAt,
      },
    });

    if (actionType === 'MUTE' || actionType === 'BAN') {
      await this.prisma.user.update({
        where: { id: targetUserId },
        data: {
          suspendedUntil: expiresAt ?? new Date('9999-12-31T23:59:59.999Z'),
          suspendedReason: dto.reason ?? actionType,
        },
      });
    }

    if (actionType === 'DELETE_CONTENT') {
      const since = new Date(Date.now() - 7 * 24 * 3600_000);
      await this.prisma.$transaction([
        this.prisma.post.updateMany({
          where: { userId: targetUserId, createdAt: { gte: since } },
          data: { status: ContentStatus.HIDDEN_BY_MOD },
        }),
        this.prisma.postComment.updateMany({
          where: { userId: targetUserId, createdAt: { gte: since } },
          data: { status: ContentStatus.HIDDEN_BY_MOD },
        }),
      ]);
    }

    void this.notificationService
      .create({
        userId: targetUserId,
        type: NotificationType.MODERATION_ACTION,
        title: `Ação de moderação: ${actionType}`,
        body: dto.reason ?? 'Você recebeu uma ação de moderação.',
      })
      .catch(() => undefined);

    return action;
  }

  async deleteComment(commentId: string, _moderatorId: string) {
    // Try anime comment first, then social post comment.
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true },
    });

    if (comment) {
      return this.prisma.comment.update({
        where: { id: commentId },
        data: { status: ContentStatus.HIDDEN_BY_MOD },
      });
    }

    const postComment = await this.prisma.postComment.findUnique({
      where: { id: commentId },
      select: { id: true },
    });

    if (postComment) {
      return this.prisma.postComment.update({
        where: { id: commentId },
        data: { status: ContentStatus.HIDDEN_BY_MOD },
      });
    }

    throw new NotFoundException('Comentário não encontrado.');
  }

  async adminListPosts(page = 1, limit = 20, status?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (page - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;

    const [posts, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, userName: true, avatar: true },
          },
          anime: {
            select: { id: true, slug: true, title: true },
          },
          _count: {
            select: { likes: true, comments: true },
          },
        },
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      data: posts,
      meta: {
        total,
        page,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async adminHidePost(postId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, status: true },
    });

    if (!post) {
      throw new NotFoundException('Post não encontrado.');
    }

    return this.prisma.post.update({
      where: { id: postId },
      data: { status: ContentStatus.HIDDEN_BY_MOD },
    });
  }

  async adminDeletePost(postId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true },
    });

    if (!post) {
      throw new NotFoundException('Post não encontrado.');
    }

    await this.prisma.post.delete({ where: { id: postId } });
    return { message: 'Post removido permanentemente.' };
  }

  async isUserSuspended(userId: string): Promise<boolean> {
    return hasActiveRestriction(this.prisma, userId);
  }

  private async validateTarget(
    targetType: CreateReportDto['targetType'],
    targetId: string,
  ) {
    let exists = false;
    switch (targetType) {
      case 'COMMENT':
        exists = !!(await this.prisma.comment.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'ROOM_MESSAGE':
        exists = !!(await this.prisma.roomMessage.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'USER':
        exists = !!(await this.prisma.user.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'ANIME':
        exists = !!(await this.prisma.anime.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'EPISODE':
        exists = !!(await this.prisma.episode.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'POST':
        exists = !!(await this.prisma.post.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
      case 'POST_COMMENT':
        exists = !!(await this.prisma.postComment.findUnique({
          where: { id: targetId },
          select: { id: true },
        }));
        break;
    }
    if (!exists) {
      throw new BadRequestException('Alvo da denúncia não encontrado.');
    }
  }
}

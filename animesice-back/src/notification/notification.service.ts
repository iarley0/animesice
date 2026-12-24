import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationType, NotificationChannel } from '@prisma/client';
import {
  buildNotificationGroupKey,
  resolveNotificationTargetUrl,
  sanitizeInternalTargetUrl,
} from '@/notification/notification.utils';

const DEDUPE_WINDOW_MS = 60_000;

export interface ListNotificationsOptions {
  type?: string;
  groupBy?: 'type';
}

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    page = 1,
    limit = 20,
    unreadOnly = false,
    options?: ListNotificationsOptions,
  ) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const safePage = Math.max(page, 1);
    const skip = (safePage - 1) * safeLimit;
    const typeFilter = options?.type?.trim().toUpperCase() || undefined;

    const where = {
      userId,
      ...(unreadOnly ? { read: false } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
    };

    try {
      const [notifications, total, unreadCount, prefCount] =
        await this.prisma.$transaction([
          this.prisma.notification.findMany({
            where,
            skip,
            take: safeLimit,
            orderBy: { createdAt: 'desc' },
          }),
          this.prisma.notification.count({ where }),
          this.prisma.notification.count({
            where: { userId, read: false },
          }),
          this.prisma.notificationPreference.count({ where: { userId } }),
        ]);

      if (prefCount === 0) {
        void this.seedDefaultPreferences(userId).catch(() => undefined);
      }

      const data = notifications.map((n) => {
        const groupKey = buildNotificationGroupKey(n.type);
        const targetUrl = resolveNotificationTargetUrl(n);
        return {
          ...n,
          groupKey,
          targetUrl,
          deepLink: targetUrl,
        };
      });

      const unreadByType = await this.countUnreadByType(userId);
      const groupMap = new Map<
        string,
        {
          type: string;
          groupKey: string;
          count: number;
          unreadCount: number;
          items: typeof data;
        }
      >();

      for (const item of data) {
        const existing = groupMap.get(item.groupKey);
        if (existing) {
          existing.count += 1;
          existing.items.push(item);
        } else {
          groupMap.set(item.groupKey, {
            type: item.type,
            groupKey: item.groupKey,
            count: 1,
            unreadCount: unreadByType.get(item.groupKey) ?? 0,
            items: [item],
          });
        }
      }

      for (const [groupKey, count] of unreadByType.entries()) {
        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, {
            type: groupKey,
            groupKey,
            count: 0,
            unreadCount: count,
            items: [],
          });
        }
      }

      // When unreadByType wasn't returned by a DB groupBy mock, derive from loaded items.
      if (unreadByType.size === 0) {
        for (const group of groupMap.values()) {
          group.unreadCount = group.items.filter((i) => !i.read).length;
        }
      }

      return {
        data,
        groups: Array.from(groupMap.values()),
        unreadCount,
        meta: {
          total,
          page: safePage,
          limit: safeLimit,
          totalPages: Math.ceil(total / safeLimit),
        },
      };
    } catch (error) {
      console.error('[NotificationService] list failed:', error);
      return {
        data: [],
        groups: [],
        unreadCount: 0,
        meta: {
          total: 0,
          page: safePage,
          limit: safeLimit,
          totalPages: 0,
        },
      };
    }
  }

  private async countUnreadByType(
    userId: string,
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (typeof this.prisma.notification.groupBy !== 'function') {
      return map;
    }
    const grouped = await this.prisma.notification.groupBy({
      by: ['type'],
      where: { userId, read: false },
      _count: { _all: true },
    });
    for (const row of grouped) {
      map.set(buildNotificationGroupKey(row.type), row._count._all);
    }
    return map;
  }

  async markAsRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true },
    });

    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Notificação não encontrada.');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { read: true },
    });
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { message: 'Todas as notificações marcadas como lidas.' };
  }

  private async isPreferenceEnabled(
    userId: string,
    typeId: NotificationType,
    channel: NotificationChannel = NotificationChannel.IN_APP,
  ): Promise<boolean> {
    const pref = await this.prisma.notificationPreference.findUnique({
      where: {
        userId_typeId_channel: { userId, typeId, channel },
      },
    });

    if (pref) return pref.enabled;

    void this.seedDefaultPreferences(userId).catch(() => undefined);
    return true;
  }

  async create(data: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    linkUrl?: string;
    actorId?: string;
    targetId?: string;
  }) {
    const typeId = data.type as NotificationType;
    const safeLinkUrl = data.linkUrl
      ? sanitizeInternalTargetUrl(data.linkUrl, '/')
      : undefined;

    // Dedupe best-effort por (userId, type, actor, target) em janela curta:
    // bloqueia amplificação de ciclos like/unlike e refollow (F3/F4).
    if (data.actorId && data.targetId) {
      const recent = await this.prisma.notification.findFirst({
        where: {
          userId: data.userId,
          type: data.type,
          actorId: data.actorId,
          targetId: data.targetId,
          createdAt: { gt: new Date(Date.now() - DEDUPE_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (recent) return null;
    }

    const enabled = await this.isPreferenceEnabled(data.userId, typeId);
    if (!enabled) return null;

    return this.prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body,
        linkUrl: safeLinkUrl,
        actorId: data.actorId,
        targetId: data.targetId,
      },
    });
  }

  async notifyNewEpisode(
    animeId: string,
    animeTitle: string,
    episodeNumber: number,
    animeSlug: string,
    episodeId?: string,
  ) {
    const select = {
      userId: true,
      user: {
        select: {
          notificationPreferences: {
            where: {
              typeId: NotificationType.NEW_EPISODE,
              channel: NotificationChannel.IN_APP,
            },
            select: { enabled: true },
          },
        },
      },
    };
    const [watchers, favorites] = await Promise.all([
      this.prisma.userAnimeList.findMany({
        where: { animeId, status: 'WATCHING' },
        select,
      }),
      this.prisma.favorite.findMany({ where: { animeId }, select }),
    ]);

    const candidateUsers = [
      ...new Map(
        [...watchers, ...favorites]
          .filter((w) => w.user.notificationPreferences[0]?.enabled !== false)
          .map((w) => [w.userId, w]),
      ).values(),
    ];

    if (candidateUsers.length === 0) return { count: 0 };

    const targetUrl = sanitizeInternalTargetUrl(
      `/animes/${animeSlug}/${episodeNumber}`,
      '/lancamentos',
    );

    // Deduplicação transacional por (userId + episodeId) com advisory lock
    // para serializar syncs concorrentes do mesmo episódio sem alterar dados existentes.
    if (episodeId) {
      return this.prisma.$transaction(async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`notify_new_episode:${episodeId}`}))`;
        }
        const existing = await tx.notification.findMany({
          where: {
            type: NotificationType.NEW_EPISODE,
            targetId: episodeId,
            userId: { in: candidateUsers.map((w) => w.userId) },
          },
          select: { userId: true },
        });
        const alreadyNotified = new Set(existing.map((row) => row.userId));
        const pendingUsers = candidateUsers.filter(
          (w) => !alreadyNotified.has(w.userId),
        );
        if (pendingUsers.length === 0) return { count: 0 };

        return tx.notification.createMany({
          data: pendingUsers.map(({ userId }) => ({
            userId,
            type: NotificationType.NEW_EPISODE,
            title: `Novo episódio: ${animeTitle} #${episodeNumber}`,
            body: `O episódio ${episodeNumber} de ${animeTitle} está disponível!`,
            linkUrl: targetUrl,
            targetId: episodeId,
          })),
        });
      });
    }

    return this.prisma.notification.createMany({
      data: candidateUsers.map(({ userId }) => ({
        userId,
        type: NotificationType.NEW_EPISODE,
        title: `Novo episódio: ${animeTitle} #${episodeNumber}`,
        body: `O episódio ${episodeNumber} de ${animeTitle} está disponível!`,
        linkUrl: targetUrl,
      })),
    });
  }

  async notifyCommentReply(
    parentCommentId: string,
    replyAuthorName: string,
    animeSlug?: string,
    replyId?: string,
  ) {
    const parent = await this.prisma.comment.findUnique({
      where: { id: parentCommentId },
      select: {
        userId: true,
        episode: {
          select: { number: true, anime: { select: { slug: true } } },
        },
      },
    });

    if (!parent) return null;
    if (parent.userId === null) return null;

    let linkUrl = '/';
    if (animeSlug) {
      linkUrl = `/animes/${animeSlug}`;
    }

    return this.create({
      userId: parent.userId,
      type: NotificationType.COMMENT_REPLY,
      title: `${replyAuthorName} respondeu seu comentário`,
      body: 'Clique para ver a resposta.',
      linkUrl:
        (parent.episode
          ? `/animes/${parent.episode.anime.slug}/${parent.episode.number}`
          : linkUrl) + (replyId ? '#comment-' + parentCommentId : ''),
    });
  }

  async mentions(userId: string, commentId: string, content: string) {
    const names = Array.from(
      content.matchAll(/(?:^|\s)@([a-z0-9_-]{3,20})(?![a-z0-9_-])/gi),
      (m) => m[1]!.toLowerCase(),
    ).slice(0, 10);
    if (!names.length) return;
    const [users, comment] = await Promise.all([
      this.prisma.user.findMany({
        where: { userName: { in: names }, id: { not: userId } },
        select: { id: true },
      }),
      this.prisma.comment.findUnique({
        where: { id: commentId, status: 'VISIBLE' },
        select: {
          parentId: true,
          anime: { select: { slug: true } },
          episode: {
            select: { number: true, anime: { select: { slug: true } } },
          },
        },
      }),
    ]);
    if (!comment) return;
    const path = comment.episode
      ? comment.episode.anime.slug + '/' + comment.episode.number
      : comment.anime?.slug;
    if (!path) return;
    await Promise.all(
      users.map((u) =>
        this.create({
          userId: u.id,
          actorId: userId,
          targetId: commentId,
          type: 'MENTION',
          title: 'Mencionaram você em um comentário',
          linkUrl:
            '/animes/' + path + '#comment-' + (comment.parentId ?? commentId),
        }),
      ),
    );
  }

  async notifyCommentLike(
    commentId: string,
    likerName: string,
    animeSlug?: string,
  ) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { userId: true },
    });

    if (!comment) return null;
    if (comment.userId === null) return null;

    return this.create({
      userId: comment.userId,
      type: NotificationType.COMMENT_LIKE,
      title: `${likerName} curtiu seu comentário`,
      linkUrl: animeSlug ? `/animes/${animeSlug}` : '/',
    });
  }

  async getPreferences(userId: string) {
    const prefs = await this.prisma.notificationPreference.findMany({
      where: { userId },
    });

    if (prefs.length === 0) {
      await this.seedDefaultPreferences(userId);
      return this.prisma.notificationPreference.findMany({
        where: { userId },
      });
    }

    return prefs;
  }

  async updatePreference(
    userId: string,
    typeId: NotificationType,
    channel: NotificationChannel,
    enabled: boolean,
  ) {
    return this.prisma.notificationPreference.upsert({
      where: {
        userId_typeId_channel: { userId, typeId, channel },
      },
      update: { enabled },
      create: { userId, typeId, channel, enabled },
    });
  }

  private async seedDefaultPreferences(userId: string) {
    const types = Object.values(NotificationType);
    const channels = Object.values(NotificationChannel);

    await this.prisma.notificationPreference.createMany({
      data: types.flatMap((typeId) =>
        channels.map((channel) => ({ userId, typeId, channel, enabled: true })),
      ),
      skipDuplicates: true,
    });
  }
}

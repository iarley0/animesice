import { NotificationService } from '@/notification/notification.service';
import { TtlCache } from '@/common/ttl-cache';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { SeasonsService } from '@/seasons/seasons.service';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  parsePageParam,
} from '@/common/constants';
import {
  AddCommunityListItemDto,
  CreateCommunityListDto,
  UpdateCommunityListDto,
  UpdateCommunityListItemDto,
} from './dto/community-list.dto';

const LIST_PUBLIC_SELECT = {
  id: true,
  slug: true,
  title: true,
  description: true,
  isPublic: true,
  isCollaborative: true,
  views: true,
  tags: true,
  createdAt: true,
  updatedAt: true,
  ownerId: true,
  owner: {
    select: {
      id: true,
      name: true,
      userName: true,
      avatar: true,
      role: true,
      vipTier: true,
      vipExpiresAt: true,
      vipNameStyle: true,
      vipAvatarFrame: true,
    },
  },
  _count: { select: { items: true, likes: true, saves: true } },
  items: {
    take: 4,
    orderBy: { order: 'asc' as const },
    select: {
      anime: {
        select: {
          id: true,
          slug: true,
          coverImage: true,
          bannerImage: true,
          title: true,
        },
      },
    },
  },
} satisfies Prisma.CommunityListSelect;

@Injectable()
export class CommunityListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    @Optional() private readonly seasons?: SeasonsService,
  ) {}

  private slugify(input: string): string {
    return (
      input
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 70) || 'lista'
    );
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = this.slugify(title);
    let slug = ['me', 'nova', 'criar', 'user'].includes(base)
      ? base + '-lista'
      : base;
    for (let i = 0; i < 20; i++) {
      const exists = await this.prisma.communityList.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!exists) return slug;
      slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;
    }
    return `${base}-${Date.now().toString(36)}`;
  }

  private canEdit(
    list: {
      isCollaborative: boolean;
      ownerId: string;
      collaborators?: { userId: string }[];
    },
    userId: string,
  ) {
    return (
      list.ownerId === userId ||
      (list.isCollaborative &&
        list.collaborators?.some((c) => c.userId === userId))
    );
  }

  private async getListOrThrow(slug: string) {
    const list = await this.prisma.communityList.findUnique({
      where: { slug },
      include: { collaborators: { select: { userId: true } } },
    });
    if (!list) throw new NotFoundException('Lista não encontrada.');
    return list;
  }

  async create(ownerId: string, dto: CreateCommunityListDto) {
    if (dto.title.trim().length < 3)
      throw new BadRequestException('Título muito curto.');
    const slug = await this.uniqueSlug(dto.title);
    const tags = (dto.tags ?? [])
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 10);
    const created = await this.prisma.communityList.create({
      data: {
        slug,
        ownerId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        isPublic: dto.isPublic ?? true,
        isCollaborative: dto.isCollaborative ?? false,
        tags,
      },
      select: LIST_PUBLIC_SELECT,
    });
    if (created?.isPublic) {
      await this.seasons
        ?.awardXp({
          userId: ownerId,
          action: 'CommunityList',
          source: created.title.trim().toLowerCase(),
        })
        .catch(() => undefined);
    }
    return created;
  }

  async update(userId: string, slug: string, dto: UpdateCommunityListDto) {
    const list = await this.getListOrThrow(slug);
    if (list.ownerId !== userId)
      throw new ForbiddenException('Sem permissão para editar esta lista.');
    const data: Prisma.CommunityListUpdateInput = {};
    if (dto.isCollaborative != null) {
      data.isCollaborative = dto.isCollaborative;
      if (!dto.isCollaborative) data.collaborators = { deleteMany: {} };
    }
    if (dto.title != null && dto.title.trim().length < 3)
      throw new BadRequestException('Título muito curto.');
    if (dto.title != null) data.title = dto.title.trim();
    if (dto.description != null)
      data.description = dto.description.trim() || null;
    if (dto.isPublic != null) data.isPublic = dto.isPublic;
    if (dto.tags != null)
      data.tags = dto.tags
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10);
    const updated = await this.prisma.communityList.update({
      where: { id: list.id },
      data,
      select: LIST_PUBLIC_SELECT,
    });
    if (!list.isPublic && updated?.isPublic) {
      await this.seasons
        ?.awardXp({
          userId: list.ownerId,
          action: 'CommunityList',
          source: updated.title.trim().toLowerCase(),
        })
        .catch(() => undefined);
    }
    return updated;
  }

  async remove(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (list.ownerId !== userId)
      throw new ForbiddenException('Apenas o dono pode excluir a lista.');
    await this.prisma.communityList.delete({ where: { id: list.id } });
    return { ok: true };
  }

  private extractMosaicCovers(
    items?: Array<{ anime?: { coverImage?: string | null } | null }>,
  ): string[] {
    if (!items?.length) return [];
    const covers: string[] = [];
    for (const item of items) {
      const cover = item.anime?.coverImage;
      if (cover) covers.push(cover);
      if (covers.length >= 4) break;
    }
    return covers;
  }

  async listPublic(query: {
    page?: string;
    limit?: string;
    sort?: string;
    q?: string;
    tag?: string;
    type?: string;
    author?: string;
    userId?: string;
  }) {
    const page = parsePageParam(query.page, DEFAULT_PAGE);
    const limit = parsePageParam(query.limit, DEFAULT_PAGE_SIZE);
    const skip = (page - 1) * limit;
    const where: Prisma.CommunityListWhereInput = { isPublic: true };
    if (query.q?.trim()) {
      where.OR = [
        { title: { contains: query.q.trim(), mode: 'insensitive' } },
        { description: { contains: query.q.trim(), mode: 'insensitive' } },
      ];
    }
    if (query.tag?.trim()) where.tags = { has: query.tag.trim().toLowerCase() };
    if (query.author?.trim()) {
      const author = query.author.trim().replace(/^@+/, '');
      if (author) {
        where.owner = {
          is: {
            OR: [{ userName: author.toLowerCase() }, { id: author }],
          },
        };
      }
    }
    if (query.type === 'ANIME' || query.type === 'MOVIE') {
      where.items = {
        some: {
          anime: {
            format: query.type === 'MOVIE' ? 'MOVIE' : { not: 'MOVIE' },
          },
        },
      };
    }
    const sort =
      query.sort === 'views'
        ? { views: 'desc' as const }
        : query.sort === 'saved' || query.sort === 'mais_salvas'
          ? { saves: { _count: 'desc' as const } }
          : query.sort === 'liked' || query.sort === 'populares'
            ? { likes: { _count: 'desc' as const } }
            : { updatedAt: 'desc' as const };
    const [rawData, total] = await this.prisma.$transaction([
      this.prisma.communityList.findMany({
        where,
        orderBy: [sort, { id: 'asc' }],
        skip,
        take: limit,
        select: LIST_PUBLIC_SELECT,
      }),
      this.prisma.communityList.count({ where }),
    ]);
    const data = rawData.map((list) => ({
      ...list,
      mosaicCovers: this.extractMosaicCovers(list.items),
    }));
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async listByUser(userName: string, viewerId?: string, page = 1, limit = 20) {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ id: userName }, { userName }] },
      select: {
        id: true,
        privacySettings: { select: { profilePublic: true } },
      },
    });
    if (
      !user ||
      (user.id !== viewerId && user.privacySettings?.profilePublic === false)
    )
      throw new NotFoundException('Usuário não encontrado.');
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const safePage = Math.max(page, 1);
    const where: Prisma.CommunityListWhereInput = {
      ownerId: user.id,
      ...(viewerId === user.id ? {} : { isPublic: true }),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.communityList.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: LIST_PUBLIC_SELECT,
      }),
      this.prisma.communityList.count({ where }),
    ]);
    return {
      data,
      meta: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getBySlug(
    slug: string,
    viewerId?: string,
    sort?: string,
    viewer?: string,
  ) {
    const list = await this.prisma.communityList.findUnique({
      where: { slug },
      select: {
        ...LIST_PUBLIC_SELECT,
        items: {
          orderBy:
            sort === 'rating'
              ? { anime: { rating: { sort: 'desc', nulls: 'last' } } }
              : sort === 'recent'
                ? { createdAt: 'desc' }
                : [{ order: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            order: true,
            note: true,
            addedById: true,
            createdAt: true,
            anime: {
              select: {
                id: true,
                slug: true,
                title: true,
                coverImage: true,
                bannerImage: true,
                format: true,
                audio: true,
                rating: true,
                episodes: { select: { id: true } },
                _count: { select: { episodes: true } },
              },
            },
          },
        },
      },
    });
    if (!list) throw new NotFoundException('Lista não encontrada.');
    const collaborators = await this.prisma.communityListCollaborator.findMany({
      where: { listId: list.id },
      select: {
        userId: true,
        role: true,
        user: {
          select: { id: true, name: true, userName: true, avatar: true },
        },
      },
    });
    const canView =
      list.isPublic ||
      list.ownerId === viewerId ||
      (list.isCollaborative &&
        collaborators.some((c) => c.userId === viewerId));
    if (!canView) throw new NotFoundException('Lista não encontrada.');
    if (viewer && list.isPublic && !this.views.get(list.id + viewer)) {
      this.views.set(list.id + viewer, true);
      await this.prisma
        .$executeRaw`UPDATE "CommunityList" SET views=views+1 WHERE id=${list.id}`;
      list.views++;
    }
    let liked = false;
    let saved = false;
    if (viewerId) {
      const [like, save] = await Promise.all([
        this.prisma.communityListLike.findUnique({
          where: { listId_userId: { listId: list.id, userId: viewerId } },
          select: { listId: true },
        }),
        this.prisma.communityListSave.findUnique({
          where: { listId_userId: { listId: list.id, userId: viewerId } },
          select: { listId: true },
        }),
      ]);
      liked = !!like;
      saved = !!save;
    }
    return {
      ...list,
      items: (list.items ?? []).map((item) => ({
        ...item,
        anime: {
          ...item.anime,
          episodeCount:
            item.anime._count?.episodes ?? item.anime.episodes?.length ?? 0,
        },
      })),
      mosaicCovers: this.extractMosaicCovers(list.items),
      collaborators,
      liked,
      saved,
      canEdit: viewerId
        ? !!this.canEdit({ ...list, collaborators }, viewerId)
        : false,
    };
  }

  private readonly views = new TtlCache<boolean>(30 * 60_000, 20000);
  async addItem(userId: string, slug: string, dto: AddCommunityListItemDto) {
    const list = await this.getListOrThrow(slug);
    if (!this.canEdit(list, userId))
      throw new ForbiddenException('Sem permissão para editar esta lista.');
    const anime = await this.prisma.anime.findUnique({
      where: { id: dto.animeId, published: true },
      select: { id: true },
    });
    if (!anime) throw new BadRequestException('Anime não encontrado.');
    const max = await this.prisma.communityListItem.aggregate({
      where: { listId: list.id },
      _max: { order: true },
    });
    const order = (max._max.order ?? -1) + 1;
    try {
      await this.prisma.$transaction([
        this.prisma.communityListItem.create({
          data: {
            listId: list.id,
            animeId: dto.animeId,
            addedById: userId,
            note: dto.note?.trim() || null,
            order,
          },
        }),
        this.prisma.communityList.update({
          where: { id: list.id },
          data: { updatedAt: new Date() },
        }),
      ]);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new BadRequestException('Este título já está na lista.');
      throw e;
    }
    return this.getBySlug(slug, userId);
  }

  async updateItem(
    userId: string,
    slug: string,
    itemId: string,
    dto: UpdateCommunityListItemDto,
  ) {
    const list = await this.getListOrThrow(slug);
    if (!this.canEdit(list, userId))
      throw new ForbiddenException('Sem permissão para editar esta lista.');
    const item = await this.prisma.communityListItem.findUnique({
      where: { id: itemId },
      select: { id: true, listId: true },
    });
    if (!item || item.listId !== list.id)
      throw new NotFoundException('Item não encontrado.');
    const data: Prisma.CommunityListItemUpdateInput = {};
    if (dto.note != null) data.note = dto.note.trim() || null;
    if (dto.order != null) data.order = dto.order;
    await this.prisma.$transaction([
      this.prisma.communityListItem.update({ where: { id: itemId }, data }),
      this.prisma.communityList.update({
        where: { id: list.id },
        data: { updatedAt: new Date() },
      }),
    ]);
    return this.getBySlug(slug, userId);
  }

  async removeItem(userId: string, slug: string, itemId: string) {
    const list = await this.getListOrThrow(slug);
    if (!this.canEdit(list, userId))
      throw new ForbiddenException('Sem permissão para editar esta lista.');
    const item = await this.prisma.communityListItem.findUnique({
      where: { id: itemId },
      select: { id: true, listId: true },
    });
    if (!item || item.listId !== list.id)
      throw new NotFoundException('Item não encontrado.');
    await this.prisma.$transaction([
      this.prisma.communityListItem.delete({ where: { id: itemId } }),
      this.prisma.communityList.update({
        where: { id: list.id },
        data: { updatedAt: new Date() },
      }),
    ]);
    return this.getBySlug(slug, userId);
  }

  async reorderItems(userId: string, slug: string, itemIds: string[]) {
    const list = await this.getListOrThrow(slug);
    if (!this.canEdit(list, userId))
      throw new ForbiddenException('Sem permissão para editar esta lista.');
    const items = await this.prisma.communityListItem.findMany({
      where: { listId: list.id },
      select: { id: true },
    });
    const existing = new Set(items.map((i) => i.id));
    if (
      itemIds.length !== items.length ||
      new Set(itemIds).size !== itemIds.length ||
      itemIds.some((id) => !existing.has(id))
    ) {
      throw new BadRequestException(
        'Lista de itens inválida para reordenação.',
      );
    }
    await this.prisma.$transaction([
      ...itemIds.map((id, index) =>
        this.prisma.communityListItem.update({
          where: { id },
          data: { order: index },
        }),
      ),
      this.prisma.communityList.update({
        where: { id: list.id },
        data: { updatedAt: new Date() },
      }),
    ]);
    return this.getBySlug(slug, userId);
  }

  async addCollaborator(userId: string, slug: string, userName: string) {
    const list = await this.getListOrThrow(slug);
    if (list.ownerId !== userId)
      throw new ForbiddenException(
        'Apenas o dono pode convidar colaboradores.',
      );
    if (!list.isCollaborative)
      throw new ForbiddenException('Ative a colaboração primeiro.');
    const normalized = userName.trim().toLowerCase();
    const target = await this.prisma.user.findUnique({
      where: { userName: normalized },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('Usuário não encontrado.');
    if (target.id === userId)
      throw new BadRequestException('O dono já edita esta lista.');
    await this.prisma.communityListCollaborator.upsert({
      where: { listId_userId: { listId: list.id, userId: target.id } },
      create: { listId: list.id, userId: target.id },
      update: {},
    });
    await this.notifications
      .create({
        userId: target.id,
        type: 'LIST_INVITE',
        actorId: userId,
        targetId: list.id,
        title: 'Você pode editar uma lista',
        linkUrl: '/comunidade/listas/' + slug,
      })
      .catch(() => undefined);
    return this.getBySlug(slug, userId);
  }

  async removeCollaborator(
    userId: string,
    slug: string,
    collaboratorId: string,
  ) {
    const list = await this.getListOrThrow(slug);
    if (list.ownerId !== userId)
      throw new ForbiddenException('Apenas o dono pode remover colaboradores.');
    await this.prisma.communityListCollaborator.deleteMany({
      where: { listId: list.id, userId: collaboratorId },
    });
    return this.getBySlug(slug, userId);
  }

  async toggleLike(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    const key = { listId_userId: { listId: list.id, userId } };
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityListLike.findUnique({
        where: key,
        select: { listId: true },
      });
      if (existing) {
        await tx.communityListLike.deleteMany({
          where: { listId: list.id, userId },
        });
      } else {
        await tx.communityListLike.upsert({
          where: key,
          create: { listId: list.id, userId },
          update: {},
        });
      }
      const likesCount = await tx.communityListLike.count({
        where: { listId: list.id },
      });
      return { liked: !existing, likesCount };
    });
    if (result.liked && list.isPublic && list.ownerId !== userId) {
      await this.seasons
        ?.awardXp({
          userId: list.ownerId,
          action: 'CommunityListLike',
          source: `${list.id}:${userId}`,
        })
        .catch(() => undefined);
    }
    return result;
  }

  async likeList(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    const key = { listId_userId: { listId: list.id, userId } };
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.communityListLike.upsert({
        where: key,
        create: { listId: list.id, userId },
        update: {},
      });
      const likesCount = await tx.communityListLike.count({
        where: { listId: list.id },
      });
      return { liked: true, likesCount };
    });
    if (list.isPublic && list.ownerId !== userId) {
      await this.seasons
        ?.awardXp({
          userId: list.ownerId,
          action: 'CommunityListLike',
          source: `${list.id}:${userId}`,
        })
        .catch(() => undefined);
    }
    return result;
  }

  async unlikeList(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    return this.prisma.$transaction(async (tx) => {
      await tx.communityListLike.deleteMany({
        where: { listId: list.id, userId },
      });
      const likesCount = await tx.communityListLike.count({
        where: { listId: list.id },
      });
      return { liked: false, likesCount };
    });
  }

  async toggleSave(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    const key = { listId_userId: { listId: list.id, userId } };
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityListSave.findUnique({
        where: key,
        select: { listId: true },
      });
      if (existing) {
        await tx.communityListSave.deleteMany({
          where: { listId: list.id, userId },
        });
      } else {
        await tx.communityListSave.upsert({
          where: key,
          create: { listId: list.id, userId },
          update: {},
        });
      }
      const savesCount = await tx.communityListSave.count({
        where: { listId: list.id },
      });
      return { saved: !existing, savesCount };
    });
  }

  async saveList(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    const key = { listId_userId: { listId: list.id, userId } };
    return this.prisma.$transaction(async (tx) => {
      await tx.communityListSave.upsert({
        where: key,
        create: { listId: list.id, userId },
        update: {},
      });
      const savesCount = await tx.communityListSave.count({
        where: { listId: list.id },
      });
      return { saved: true, savesCount };
    });
  }

  async unsaveList(userId: string, slug: string) {
    const list = await this.getListOrThrow(slug);
    if (!list.isPublic && !this.canEdit(list, userId))
      throw new NotFoundException('Lista não encontrada.');
    return this.prisma.$transaction(async (tx) => {
      await tx.communityListSave.deleteMany({
        where: { listId: list.id, userId },
      });
      const savesCount = await tx.communityListSave.count({
        where: { listId: list.id },
      });
      return { saved: false, savesCount };
    });
  }

  async myLists(userId: string, page = 1, limit = 20) {
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const safePage = Math.max(page, 1);
    const where = {
      OR: [
        { ownerId: userId },
        { isCollaborative: true, collaborators: { some: { userId } } },
      ],
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.communityList.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: LIST_PUBLIC_SELECT,
      }),
      this.prisma.communityList.count({ where }),
    ]);
    return {
      data,
      meta: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }
}

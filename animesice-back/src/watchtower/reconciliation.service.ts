import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnimeAliasSource,
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  Prisma,
  ReconciliationReviewStatus,
} from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

export interface LinkExternalIdentityInput {
  animeId: string;
  provider: ExternalMetadataProvider;
  externalId: string;
  relation?: ExternalIdentityRelation;
  season?: number | null;
  blockingKeys?: string[];
  evidence?: Prisma.InputJsonValue | null;
}

export interface QueueReviewInput {
  animeId: string;
  provider: ExternalMetadataProvider;
  bestScore: number | null;
  candidates: Prisma.InputJsonValue;
  incomingSnapshot: Prisma.InputJsonValue;
  reason?: string | null;
}

export interface ApproveReviewInput {
  externalId: string;
  relation?: ExternalIdentityRelation;
  season?: number | null;
  malId?: number | null;
  englishTitle?: string | null;
}

export interface ListReviewsQuery {
  status?: ReconciliationReviewStatus;
  provider?: ExternalMetadataProvider;
  page?: number;
  limit?: number;
}

function parsePositiveInt(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeSeasonForRelation(
  relation: ExternalIdentityRelation,
  season?: number | null,
): number | null {
  if (relation === ExternalIdentityRelation.EXACT) {
    return null;
  }
  if (season === undefined || season === null) {
    throw new BadRequestException(
      'Relação PART_OF exige número de temporada positivo (season).',
    );
  }
  if (!Number.isInteger(season) || season <= 0) {
    throw new BadRequestException('Temporada (season) deve ser inteiro > 0.');
  }
  return season;
}

function aliasSourceForProvider(
  provider: ExternalMetadataProvider,
): AnimeAliasSource {
  switch (provider) {
    case ExternalMetadataProvider.ANILIST:
      return AnimeAliasSource.ANILIST;
    case ExternalMetadataProvider.MAL:
      return AnimeAliasSource.MAL;
    case ExternalMetadataProvider.TMDB:
      return AnimeAliasSource.TMDB;
  }
}

@Injectable()
export class ReconciliationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Vincula uma identidade externa ao Anime canônico em transação, garantindo
   * unicidade global de (provider, externalId), preservando PART_OF/season e
   * mantendo dual-write nas colunas legadas Anime.anilistId / Anime.malId.
   */
  async linkExternalIdentity(input: LinkExternalIdentityInput) {
    const externalId = input.externalId.trim();
    if (!externalId) {
      throw new BadRequestException('externalId é obrigatório.');
    }
    const relation = input.relation ?? ExternalIdentityRelation.EXACT;
    const season = normalizeSeasonForRelation(relation, input.season);

    return this.prisma.$transaction(async (tx) =>
      this.linkExternalIdentityTx(tx, {
        ...input,
        externalId,
        relation,
        season,
      }),
    );
  }

  async linkExternalIdentityTx(
    tx: Prisma.TransactionClient,
    input: {
      animeId: string;
      provider: ExternalMetadataProvider;
      externalId: string;
      relation: ExternalIdentityRelation;
      season: number | null;
      blockingKeys?: string[];
      evidence?: Prisma.InputJsonValue | null;
    },
  ) {
    const anime = await tx.anime.findUnique({
      where: { id: input.animeId },
      select: { id: true, anilistId: true, malId: true },
    });
    if (!anime) {
      throw new NotFoundException('Anime não encontrado.');
    }

    const existing = await tx.animeExternalId.findUnique({
      where: {
        provider_externalId: {
          provider: input.provider,
          externalId: input.externalId,
        },
      },
    });
    if (existing && existing.animeId !== input.animeId) {
      throw new ConflictException(
        `Identidade ${input.provider}:${input.externalId} já vinculada ao anime ${existing.animeId}.`,
      );
    }

    const numericId = parsePositiveInt(input.externalId);
    if (
      input.provider === ExternalMetadataProvider.ANILIST &&
      numericId !== null
    ) {
      const legacyOwner = await tx.anime.findFirst({
        where: { anilistId: numericId, id: { not: input.animeId } },
        select: { id: true },
      });
      if (legacyOwner) {
        throw new ConflictException(
          `anilistId ${numericId} já pertence ao anime ${legacyOwner.id}.`,
        );
      }
    }
    if (input.provider === ExternalMetadataProvider.MAL && numericId !== null) {
      const legacyOwner = await tx.anime.findFirst({
        where: { malId: numericId, id: { not: input.animeId } },
        select: { id: true },
      });
      if (legacyOwner) {
        throw new ConflictException(
          `malId ${numericId} já pertence ao anime ${legacyOwner.id}.`,
        );
      }
    }

    // Nunca substitui uma relação PART_OF já gravada por EXACT implicitamente.
    const effectiveRelation =
      existing?.relation === ExternalIdentityRelation.PART_OF &&
      input.relation === ExternalIdentityRelation.EXACT
        ? ExternalIdentityRelation.PART_OF
        : input.relation;
    const effectiveSeason =
      effectiveRelation === ExternalIdentityRelation.PART_OF
        ? (input.season ?? existing?.season ?? 1)
        : null;

    const saved = existing
      ? await tx.animeExternalId.update({
          where: { id: existing.id },
          data: {
            relation: effectiveRelation,
            season: effectiveSeason,
            ...(input.blockingKeys ? { blockingKeys: input.blockingKeys } : {}),
            ...(input.evidence !== undefined
              ? {
                  evidence:
                    input.evidence === null ? Prisma.JsonNull : input.evidence,
                }
              : {}),
          },
        })
      : await tx.animeExternalId.create({
          data: {
            animeId: input.animeId,
            provider: input.provider,
            externalId: input.externalId,
            relation: effectiveRelation,
            season: effectiveSeason,
            blockingKeys: input.blockingKeys ?? [],
            ...(input.evidence !== undefined && input.evidence !== null
              ? { evidence: input.evidence }
              : {}),
          },
        });

    // Dual-write nas colunas legadas sem sobrescrever múltiplos vínculos PART_OF.
    if (
      input.provider === ExternalMetadataProvider.ANILIST &&
      numericId !== null &&
      effectiveRelation === ExternalIdentityRelation.EXACT &&
      anime.anilistId !== numericId
    ) {
      await tx.anime.update({
        where: { id: input.animeId },
        data: { anilistId: numericId },
      });
    } else if (
      input.provider === ExternalMetadataProvider.MAL &&
      numericId !== null &&
      ((effectiveRelation === ExternalIdentityRelation.EXACT &&
        anime.malId !== numericId) ||
        (effectiveRelation === ExternalIdentityRelation.PART_OF &&
          anime.malId === null))
    ) {
      await tx.anime.update({
        where: { id: input.animeId },
        data: { malId: numericId },
      });
    }

    return saved;
  }

  /**
   * Enfileira (ou atualiza de forma idempotente) um item PENDING de revisão
   * humana para o par (animeId, provider), sem gravar vínculo no Anime.
   */
  async queueReview(input: QueueReviewInput) {
    const existing = await this.prisma.reconciliationReview.findFirst({
      where: {
        animeId: input.animeId,
        provider: input.provider,
        status: ReconciliationReviewStatus.PENDING,
      },
      select: { id: true },
    });

    if (existing) {
      return this.prisma.reconciliationReview.update({
        where: { id: existing.id },
        data: {
          bestScore: input.bestScore,
          candidates: input.candidates,
          incomingSnapshot: input.incomingSnapshot,
          reason: input.reason ?? null,
        },
      });
    }

    return this.prisma.reconciliationReview.create({
      data: {
        animeId: input.animeId,
        provider: input.provider,
        status: ReconciliationReviewStatus.PENDING,
        bestScore: input.bestScore,
        candidates: input.candidates,
        incomingSnapshot: input.incomingSnapshot,
        reason: input.reason ?? null,
      },
    });
  }

  async listReviews(query: ListReviewsQuery = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const where: Prisma.ReconciliationReviewWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.reconciliationReview.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          anime: {
            select: {
              id: true,
              slug: true,
              title: true,
              year: true,
              format: true,
              anilistId: true,
              malId: true,
            },
          },
        },
      }),
      this.prisma.reconciliationReview.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getReview(id: string) {
    const review = await this.prisma.reconciliationReview.findUnique({
      where: { id },
      include: {
        anime: {
          select: {
            id: true,
            slug: true,
            title: true,
            year: true,
            format: true,
            studios: true,
            anilistId: true,
            malId: true,
            externalIds: true,
            aliases: true,
          },
        },
      },
    });
    if (!review) {
      throw new NotFoundException('Revisão de reconciliação não encontrada.');
    }
    return review;
  }

  /**
   * Aprova manualmente um item PENDING: revalida unicidade do externalId,
   * transiciona o status atomicamente (bloqueando decisões concorrentes) e
   * grava o vínculo na mesma transação.
   */
  async approveReview(
    id: string,
    input: ApproveReviewInput,
    reviewerUserId?: string,
  ) {
    const externalId = input.externalId.trim();
    if (!externalId) {
      throw new BadRequestException('externalId é obrigatório para aprovação.');
    }
    const relation = input.relation ?? ExternalIdentityRelation.EXACT;
    const season = normalizeSeasonForRelation(relation, input.season);

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.reconciliationReview.findUnique({
        where: { id },
      });
      if (!review) {
        throw new NotFoundException('Revisão de reconciliação não encontrada.');
      }
      if (review.status !== ReconciliationReviewStatus.PENDING) {
        throw new ConflictException(
          `Revisão já está em status ${review.status}.`,
        );
      }

      const claimed = await tx.reconciliationReview.updateMany({
        where: { id, status: ReconciliationReviewStatus.PENDING },
        data: {
          status: ReconciliationReviewStatus.APPROVED,
          selectedExternalId: externalId,
          selectedRelation: relation,
          selectedSeason: season,
          resolvedByUserId: reviewerUserId ?? null,
          resolvedAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          'Revisão já foi decidida concorrentemente.',
        );
      }

      const externalLink = await this.linkExternalIdentityTx(tx, {
        animeId: review.animeId,
        provider: review.provider,
        externalId,
        relation,
        season,
        evidence: {
          source: 'manual_review',
          reviewId: review.id,
          resolvedByUserId: reviewerUserId ?? null,
        },
      });

      if (
        input.malId &&
        Number.isSafeInteger(input.malId) &&
        input.malId > 0 &&
        review.provider !== ExternalMetadataProvider.MAL
      ) {
        await this.linkExternalIdentityTx(tx, {
          animeId: review.animeId,
          provider: ExternalMetadataProvider.MAL,
          externalId: String(input.malId),
          relation,
          season,
          evidence: {
            source: 'manual_review',
            reviewId: review.id,
            linkedWith: `${review.provider}:${externalId}`,
          },
        });
      }

      const englishTitle = input.englishTitle?.trim();
      if (englishTitle) {
        await tx.animeAlias.upsert({
          where: {
            animeId_locale_title: {
              animeId: review.animeId,
              locale: 'en',
              title: englishTitle,
            },
          },
          update: {
            isPrimary: true,
          },
          create: {
            animeId: review.animeId,
            locale: 'en',
            title: englishTitle,
            source: aliasSourceForProvider(review.provider),
            isPrimary: true,
          },
        });
      }

      const updatedReview = await tx.reconciliationReview.findUnique({
        where: { id },
      });
      return {
        review: updatedReview,
        externalLink,
      };
    });
  }

  async rejectReview(id: string, reason?: string, reviewerUserId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const review = await tx.reconciliationReview.findUnique({
        where: { id },
      });
      if (!review) {
        throw new NotFoundException('Revisão de reconciliação não encontrada.');
      }
      if (review.status !== ReconciliationReviewStatus.PENDING) {
        throw new ConflictException(
          `Revisão já está em status ${review.status}.`,
        );
      }

      const claimed = await tx.reconciliationReview.updateMany({
        where: { id, status: ReconciliationReviewStatus.PENDING },
        data: {
          status: ReconciliationReviewStatus.REJECTED,
          reason: reason?.trim() || review.reason || null,
          resolvedByUserId: reviewerUserId ?? null,
          resolvedAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          'Revisão já foi decidida concorrentemente.',
        );
      }

      return tx.reconciliationReview.findUnique({ where: { id } });
    });
  }
}

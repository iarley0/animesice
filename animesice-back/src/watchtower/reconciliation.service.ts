import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnimeAliasSource,
  AnimeAliasLocale,
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  Prisma,
  ReconciliationReviewStatus,
} from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { normalizeAliasTitle } from '@/common/anime-title';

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
  scopeKey?: string;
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

const PG_INT4_MAX = 2_147_483_647;
const EXTERNAL_ID_PATTERN = /^[1-9]\d{0,9}$/;
const SEASON_SCOPE_PATTERN = /^source:[^:]+:season:[1-9]\d*$/;

function normalizeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? trimmed
      : undefined;
  } catch {
    return undefined;
  }
}

function parsePositiveInt4(value: string): number | null {
  if (!EXTERNAL_ID_PATTERN.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= PG_INT4_MAX
    ? parsed
    : null;
}

function assertValidExternalId(raw: string, fieldName = 'externalId'): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || parsePositiveInt4(trimmed) === null) {
    throw new BadRequestException(
      `${fieldName} deve ser string numérica positiva entre 1 e ${PG_INT4_MAX}.`,
    );
  }
  return trimmed;
}

function isPrismaUniqueError(err: unknown): boolean {
  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === 'P2002'
  ) {
    return true;
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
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
    const externalId = assertValidExternalId(input.externalId);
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
    const externalId = assertValidExternalId(input.externalId);
    const season = normalizeSeasonForRelation(input.relation, input.season);

    // Serializa vínculos concorrentes para o mesmo Anime dentro da transação.
    if (typeof tx.$queryRaw === 'function') {
      await tx.$queryRaw`
        SELECT "id" FROM "Anime" WHERE "id" = ${input.animeId} FOR UPDATE
      `;
    }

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
          externalId,
        },
      },
    });
    if (existing && existing.animeId !== input.animeId) {
      throw new ConflictException(
        `Identidade ${input.provider}:${externalId} já vinculada ao anime ${existing.animeId}.`,
      );
    }

    const numericId = parsePositiveInt4(externalId);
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
        ? (season ?? existing?.season ?? 1)
        : null;

    // Preserva Anime.anilistId/malId e identidades EXACT já vinculadas a este Anime.
    if (effectiveRelation === ExternalIdentityRelation.EXACT) {
      if (
        input.provider === ExternalMetadataProvider.ANILIST &&
        anime.anilistId !== null &&
        anime.anilistId !== numericId
      ) {
        throw new ConflictException(
          `Anime ${input.animeId} já possui anilistId ${anime.anilistId}; não é permitido sobrescrever com ${externalId}.`,
        );
      }
      if (
        input.provider === ExternalMetadataProvider.MAL &&
        anime.malId !== null &&
        anime.malId !== numericId
      ) {
        throw new ConflictException(
          `Anime ${input.animeId} já possui malId ${anime.malId}; não é permitido sobrescrever com ${externalId}.`,
        );
      }
      if (typeof tx.animeExternalId.findFirst === 'function') {
        const conflictingExact = await tx.animeExternalId.findFirst({
          where: {
            animeId: input.animeId,
            provider: input.provider,
            relation: ExternalIdentityRelation.EXACT,
            externalId: { not: externalId },
          },
          select: { id: true, externalId: true },
        });
        if (conflictingExact) {
          throw new ConflictException(
            `Anime ${input.animeId} já possui identidade EXACT ${input.provider}:${conflictingExact.externalId}; não é permitido sobrescrever com ${externalId}.`,
          );
        }
      }
    }

    try {
      const saved = existing
        ? await tx.animeExternalId.update({
            where: { id: existing.id },
            data: {
              relation: effectiveRelation,
              season: effectiveSeason,
              ...(input.blockingKeys
                ? { blockingKeys: input.blockingKeys }
                : {}),
              ...(input.evidence !== undefined
                ? {
                    evidence:
                      input.evidence === null
                        ? Prisma.JsonNull
                        : input.evidence,
                  }
                : {}),
            },
          })
        : await tx.animeExternalId.create({
            data: {
              animeId: input.animeId,
              provider: input.provider,
              externalId,
              relation: effectiveRelation,
              season: effectiveSeason,
              blockingKeys: input.blockingKeys ?? [],
              ...(input.evidence !== undefined && input.evidence !== null
                ? { evidence: input.evidence }
                : {}),
            },
          });

      // Dual-write nas colunas legadas apenas quando ainda estiverem vazias (nunca sobrescreve).
      if (
        input.provider === ExternalMetadataProvider.ANILIST &&
        numericId !== null &&
        effectiveRelation === ExternalIdentityRelation.EXACT &&
        anime.anilistId === null
      ) {
        await tx.anime.update({
          where: { id: input.animeId },
          data: { anilistId: numericId },
        });
      } else if (
        input.provider === ExternalMetadataProvider.MAL &&
        numericId !== null &&
        anime.malId === null
      ) {
        await tx.anime.update({
          where: { id: input.animeId },
          data: { malId: numericId },
        });
      }

      return saved;
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new ConflictException(
          `Conflito concorrente ao vincular ${input.provider}:${externalId} ao anime ${input.animeId}.`,
        );
      }
      throw err;
    }
  }

  /**
   * Enfileira (ou atualiza de forma idempotente) um item PENDING de revisão
   * humana para o trio (animeId, provider, scopeKey), sem gravar vínculo no Anime.
   */
  async queueReview(input: QueueReviewInput) {
    const scopeKey = input.scopeKey?.trim() || 'global';
    const existing = await this.prisma.reconciliationReview.findFirst({
      where: {
        animeId: input.animeId,
        provider: input.provider,
        scopeKey,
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

    try {
      return await this.prisma.reconciliationReview.create({
        data: {
          animeId: input.animeId,
          provider: input.provider,
          scopeKey,
          status: ReconciliationReviewStatus.PENDING,
          bestScore: input.bestScore,
          candidates: input.candidates,
          incomingSnapshot: input.incomingSnapshot,
          reason: input.reason ?? null,
        },
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        const concurrent = await this.prisma.reconciliationReview.findFirst({
          where: {
            animeId: input.animeId,
            provider: input.provider,
            scopeKey,
            status: ReconciliationReviewStatus.PENDING,
          },
          select: { id: true },
        });
        if (concurrent) {
          return this.prisma.reconciliationReview.update({
            where: { id: concurrent.id },
            data: {
              bestScore: input.bestScore,
              candidates: input.candidates,
              incomingSnapshot: input.incomingSnapshot,
              reason: input.reason ?? null,
            },
          });
        }
      }
      throw err;
    }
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
    const externalId = assertValidExternalId(input.externalId);
    const relation = input.relation ?? ExternalIdentityRelation.EXACT;
    const season = normalizeSeasonForRelation(relation, input.season);
    if (input.malId !== undefined && input.malId !== null) {
      if (
        typeof input.malId !== 'number' ||
        !Number.isInteger(input.malId) ||
        input.malId < 1 ||
        input.malId > PG_INT4_MAX
      ) {
        throw new BadRequestException(
          `malId deve ser inteiro positivo entre 1 e ${PG_INT4_MAX}.`,
        );
      }
    }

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
      if (
        review.provider === ExternalMetadataProvider.MAL &&
        input.malId !== undefined &&
        input.malId !== null &&
        String(input.malId) !== externalId
      ) {
        throw new BadRequestException(
          `malId (${input.malId}) diverge do externalId (${externalId}) em revisão do provedor MAL.`,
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
        input.malId !== undefined &&
        input.malId !== null &&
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
            animeId_locale_normalizedTitle: {
              animeId: review.animeId,
              locale: AnimeAliasLocale.en,
              normalizedTitle: normalizeAliasTitle(englishTitle),
            },
          },
          update: {
            isPrimary: true,
            kind: 'MAIN',
          },
          create: {
            animeId: review.animeId,
            locale: AnimeAliasLocale.en,
            title: englishTitle,
            normalizedTitle: normalizeAliasTitle(englishTitle),
            kind: 'MAIN',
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

  /**
   * Resolve uma revisão local de temporada (gerada pelo CatalogScanner) selecionando
   * um candidato Anime local existente no snapshot, sem vincular externalId ao S1 base.
   */
  async resolveLocalCandidate(
    id: string,
    candidateAnimeId: string,
    reviewerUserId?: string,
  ) {
    const trimmedId = candidateAnimeId?.trim();
    if (!trimmedId) {
      throw new BadRequestException('candidateAnimeId é obrigatório.');
    }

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

      const candidates = Array.isArray(review.candidates)
        ? (review.candidates as Array<{ id?: string }>)
        : [];
      const inSnapshot = candidates.some(
        (c) =>
          typeof c?.id === 'string' &&
          c.id.trim().length > 0 &&
          c.id.trim() === trimmedId,
      );
      const isSeasonReview =
        review.scopeKey == null || SEASON_SCOPE_PATTERN.test(review.scopeKey);
      if (
        review.scopeKey === 'source:schedule-sync:global' ||
        !isSeasonReview ||
        !inSnapshot
      ) {
        throw new BadRequestException(
          'candidateAnimeId não pertence aos candidatos desta revisão.',
        );
      }

      const targetAnime = await tx.anime.findUnique({
        where: { id: trimmedId },
        select: { id: true, slug: true, audio: true },
      });
      if (!targetAnime) {
        throw new NotFoundException('Anime candidato não encontrado.');
      }

      const snap = (review.incomingSnapshot ?? {}) as {
        season?: number;
        sourceId?: string;
        sourceSlug?: string;
        sourceUrl?: string;
        externalUrl?: string;
      };
      const externalUrl =
        normalizeHttpUrl(snap.sourceUrl) ?? normalizeHttpUrl(snap.externalUrl);
      const season =
        typeof snap.season === 'number' && snap.season > 0 ? snap.season : null;

      const claimed = await tx.reconciliationReview.updateMany({
        where: { id, status: ReconciliationReviewStatus.PENDING },
        data: {
          status: ReconciliationReviewStatus.APPROVED,
          selectedExternalId: targetAnime.id,
          selectedRelation: ExternalIdentityRelation.PART_OF,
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

      if (snap.sourceId && snap.sourceSlug && externalUrl) {
        await tx.animeSource.upsert({
          where: {
            animeId_sourceId: {
              animeId: targetAnime.id,
              sourceId: snap.sourceId,
            },
          },
          update: {
            externalUrl,
            externalKey: snap.sourceSlug,
            audio: targetAnime.audio,
            confidence: 1,
            verifiedAt: new Date(),
            lastError: null,
          },
          create: {
            animeId: targetAnime.id,
            sourceId: snap.sourceId,
            externalUrl,
            externalKey: snap.sourceSlug,
            audio: targetAnime.audio,
            confidence: 1,
            verifiedAt: new Date(),
          },
        });
      }

      const updatedReview = await tx.reconciliationReview.findUnique({
        where: { id },
      });
      return {
        review: updatedReview,
        targetAnimeId: targetAnime.id,
        targetSlug: targetAnime.slug,
      };
    });
  }
}

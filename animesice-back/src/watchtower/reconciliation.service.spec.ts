import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  ReconciliationReviewStatus,
} from '@prisma/client';
import { ReconciliationService } from './reconciliation.service';

function makeMocks() {
  const tx = {
    anime: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    animeExternalId: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    reconciliationReview: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    animeAlias: {
      upsert: jest.fn(),
    },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (client: typeof tx) => Promise<unknown>)(tx);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
  };

  return { prisma, tx };
}

describe('ReconciliationService', () => {
  it('vincula externalId EXACT e faz dual-write em Anime.anilistId', async () => {
    const { prisma, tx } = makeMocks();
    tx.anime.findUnique.mockResolvedValue({
      id: 'a1',
      anilistId: null,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValue(null);
    tx.anime.findFirst.mockResolvedValue(null);
    tx.animeExternalId.create.mockResolvedValue({
      id: 'ext-1',
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      externalId: '154587',
      relation: ExternalIdentityRelation.EXACT,
      season: null,
    });

    const svc = new ReconciliationService(prisma as any);
    const link = await svc.linkExternalIdentity({
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      externalId: '154587',
    });

    expect(link.externalId).toBe('154587');
    expect(tx.anime.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { anilistId: 154587 },
    });
  });

  it('bloqueia externalId já vinculado a outro Anime com ConflictException', async () => {
    const { prisma, tx } = makeMocks();
    tx.anime.findUnique.mockResolvedValue({
      id: 'a2',
      anilistId: null,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValue({
      id: 'ext-1',
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      externalId: '154587',
    });

    const svc = new ReconciliationService(prisma as any);
    await expect(
      svc.linkExternalIdentity({
        animeId: 'a2',
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '154587',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.animeExternalId.create).not.toHaveBeenCalled();
    expect(tx.anime.update).not.toHaveBeenCalled();
  });

  it('preserva relação PART_OF com número de temporada e rejeita PART_OF sem season', async () => {
    const { prisma, tx } = makeMocks();
    const svc = new ReconciliationService(prisma as any);

    await expect(
      svc.linkExternalIdentity({
        animeId: 'a1',
        provider: ExternalMetadataProvider.MAL,
        externalId: '25777',
        relation: ExternalIdentityRelation.PART_OF,
      }),
    ).rejects.toThrow(BadRequestException);

    tx.anime.findUnique.mockResolvedValue({
      id: 'a1',
      anilistId: null,
      malId: 16498,
    });
    tx.animeExternalId.findUnique.mockResolvedValue({
      id: 'ext-s2',
      animeId: 'a1',
      provider: ExternalMetadataProvider.MAL,
      externalId: '25777',
      relation: ExternalIdentityRelation.PART_OF,
      season: 2,
    });
    tx.anime.findFirst.mockResolvedValue(null);
    tx.animeExternalId.update.mockResolvedValue({
      id: 'ext-s2',
      animeId: 'a1',
      provider: ExternalMetadataProvider.MAL,
      externalId: '25777',
      relation: ExternalIdentityRelation.PART_OF,
      season: 2,
    });

    // Tentar vincular como EXACT não substitui PART_OF já existente.
    const saved = await svc.linkExternalIdentity({
      animeId: 'a1',
      provider: ExternalMetadataProvider.MAL,
      externalId: '25777',
      relation: ExternalIdentityRelation.EXACT,
    });
    expect(saved.relation).toBe(ExternalIdentityRelation.PART_OF);
    expect(saved.season).toBe(2);
    // Não sobrescreve malId legado já preenchido com outra temporada.
    expect(tx.anime.update).not.toHaveBeenCalled();
  });

  it('queueReview é idempotente e atualiza revisão PENDING existente', async () => {
    const { prisma } = makeMocks();
    prisma.reconciliationReview.findFirst.mockResolvedValueOnce(null);
    prisma.reconciliationReview.create.mockResolvedValueOnce({ id: 'rev-1' });

    const svc = new ReconciliationService(prisma as any);
    await svc.queueReview({
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      bestScore: 0.72,
      candidates: [],
      incomingSnapshot: { title: 'Test' },
    });
    expect(prisma.reconciliationReview.create).toHaveBeenCalledTimes(1);

    prisma.reconciliationReview.findFirst.mockResolvedValueOnce({
      id: 'rev-1',
    });
    prisma.reconciliationReview.update.mockResolvedValueOnce({ id: 'rev-1' });
    await svc.queueReview({
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      bestScore: 0.74,
      candidates: [],
      incomingSnapshot: { title: 'Test' },
    });
    expect(prisma.reconciliationReview.update).toHaveBeenCalledWith({
      where: { id: 'rev-1' },
      data: expect.objectContaining({ bestScore: 0.74 }),
    });
  });

  it('approveReview bloqueia decisão concorrente e grava vínculo + alias en quando pendente', async () => {
    const { prisma, tx } = makeMocks();
    tx.reconciliationReview.findUnique
      .mockResolvedValueOnce({
        id: 'rev-1',
        animeId: 'a1',
        provider: ExternalMetadataProvider.ANILIST,
        status: ReconciliationReviewStatus.PENDING,
      })
      .mockResolvedValueOnce({
        id: 'rev-1',
        status: ReconciliationReviewStatus.APPROVED,
      });
    tx.reconciliationReview.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.anime.findUnique.mockResolvedValue({
      id: 'a1',
      anilistId: null,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValue(null);
    tx.anime.findFirst.mockResolvedValue(null);
    tx.animeExternalId.create.mockResolvedValue({
      id: 'ext-1',
      provider: ExternalMetadataProvider.ANILIST,
      externalId: '16498',
    });

    const svc = new ReconciliationService(prisma as any);
    const result = await svc.approveReview(
      'rev-1',
      { externalId: '16498', englishTitle: 'Attack on Titan' },
      'admin-1',
    );
    expect(result.review?.status).toBe(ReconciliationReviewStatus.APPROVED);
    expect(tx.animeAlias.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          locale: 'en',
          title: 'Attack on Titan',
        }),
      }),
    );

    // Decisão concorrente (updateMany count = 0) lança ConflictException.
    tx.reconciliationReview.findUnique.mockResolvedValueOnce({
      id: 'rev-2',
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      status: ReconciliationReviewStatus.PENDING,
    });
    tx.reconciliationReview.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      svc.approveReview('rev-2', { externalId: '999' }, 'admin-2'),
    ).rejects.toThrow(ConflictException);
  });

  it('rejectReview lança NotFoundException se revisão não existe e marca REJECTED sem alterar Anime', async () => {
    const { prisma, tx } = makeMocks();
    tx.reconciliationReview.findUnique.mockResolvedValueOnce(null);
    const svc = new ReconciliationService(prisma as any);
    await expect(svc.rejectReview('missing')).rejects.toThrow(
      NotFoundException,
    );

    tx.reconciliationReview.findUnique
      .mockResolvedValueOnce({
        id: 'rev-1',
        status: ReconciliationReviewStatus.PENDING,
        reason: null,
      })
      .mockResolvedValueOnce({
        id: 'rev-1',
        status: ReconciliationReviewStatus.REJECTED,
      });
    tx.reconciliationReview.updateMany.mockResolvedValueOnce({ count: 1 });
    const rejected = await svc.rejectReview('rev-1', 'falso positivo', 'u1');
    expect(rejected?.status).toBe(ReconciliationReviewStatus.REJECTED);
    expect(tx.anime.update).not.toHaveBeenCalled();
  });
});

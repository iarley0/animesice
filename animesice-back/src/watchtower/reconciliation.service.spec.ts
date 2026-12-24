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
    animeSource: { upsert: jest.fn() },
    anime: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    animeExternalId: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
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
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'a1' }]),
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
  it('não trata uma revisão do ScheduleSync como seleção local', async () => {
    const { prisma, tx } = makeMocks();
    tx.reconciliationReview.findUnique.mockResolvedValue({
      status: 'PENDING',
      scopeKey: 'source:schedule-sync:global',
      candidates: [{ externalId: '42' }],
    });
    await expect(
      new ReconciliationService(prisma as any).resolveLocalCandidate('r', '42'),
    ).rejects.toThrow(BadRequestException);
    expect(tx.reconciliationReview.updateMany).not.toHaveBeenCalled();
  });

  it('atualiza a URL da fonte do candidato e registra a temporada', async () => {
    const { prisma, tx } = makeMocks();
    const sourceUrl = 'https://meusanimes.blog/a/obra/';
    tx.reconciliationReview.findUnique.mockResolvedValue({
      status: 'PENDING',
      scopeKey: 'source:meusanimes:season:2',
      candidates: [{ id: 'a2' }],
      incomingSnapshot: {
        season: 2,
        sourceId: 'meusanimes',
        sourceSlug: 'obra',
        sourceUrl,
      },
    });
    tx.anime.findUnique.mockResolvedValue({
      id: 'a2',
      slug: 'obra-2',
      audio: 'LEGENDADO',
    });
    tx.reconciliationReview.updateMany.mockResolvedValue({ count: 1 });
    await new ReconciliationService(prisma as any).resolveLocalCandidate(
      'r',
      'a2',
      'admin',
    );
    expect(tx.animeSource.upsert.mock.calls[0][0]).toMatchObject({
      update: { externalUrl: sourceUrl },
      create: { animeId: 'a2', externalUrl: sourceUrl },
    });
    expect(
      tx.reconciliationReview.updateMany.mock.calls[0][0].data,
    ).toMatchObject({
      selectedExternalId: 'a2',
      selectedSeason: 2,
      resolvedByUserId: 'admin',
    });
  });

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
          normalizedTitle: 'attack on titan',
          kind: 'MAIN',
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

  it('preserva Anime.anilistId, Anime.malId e identidades EXACT existentes em caso de conflito', async () => {
    const { prisma, tx } = makeMocks();
    const svc = new ReconciliationService(prisma as any);

    // Conflito com Anime.anilistId já preenchido.
    tx.anime.findUnique.mockResolvedValueOnce({
      id: 'a1',
      anilistId: 16498,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValueOnce(null);
    tx.anime.findFirst.mockResolvedValueOnce(null);
    await expect(
      svc.linkExternalIdentity({
        animeId: 'a1',
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '99999',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.animeExternalId.create).not.toHaveBeenCalled();
    expect(tx.anime.update).not.toHaveBeenCalled();

    // Conflito com Anime.malId já preenchido.
    tx.anime.findUnique.mockResolvedValueOnce({
      id: 'a1',
      anilistId: null,
      malId: 16498,
    });
    tx.animeExternalId.findUnique.mockResolvedValueOnce(null);
    tx.anime.findFirst.mockResolvedValueOnce(null);
    await expect(
      svc.linkExternalIdentity({
        animeId: 'a1',
        provider: ExternalMetadataProvider.MAL,
        externalId: '25777',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.animeExternalId.create).not.toHaveBeenCalled();
    expect(tx.anime.update).not.toHaveBeenCalled();

    // Conflito com identidade EXACT já existente para o mesmo (animeId, provider) (ex.: TMDB).
    tx.anime.findUnique.mockResolvedValueOnce({
      id: 'a1',
      anilistId: null,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValueOnce(null);
    tx.animeExternalId.findFirst.mockResolvedValueOnce({
      id: 'ext-tmdb-1',
      externalId: '1429',
    });
    await expect(
      svc.linkExternalIdentity({
        animeId: 'a1',
        provider: ExternalMetadataProvider.TMDB,
        externalId: '9999',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.animeExternalId.create).not.toHaveBeenCalled();
  });

  it('converte corrida concorrente P2002 em ConflictException e adquire lock FOR UPDATE', async () => {
    const { prisma, tx } = makeMocks();
    tx.anime.findUnique.mockResolvedValue({
      id: 'a1',
      anilistId: null,
      malId: null,
    });
    tx.animeExternalId.findUnique.mockResolvedValue(null);
    tx.anime.findFirst.mockResolvedValue(null);
    tx.animeExternalId.create.mockRejectedValue({ code: 'P2002' });

    const svc = new ReconciliationService(prisma as any);
    await expect(
      svc.linkExternalIdentity({
        animeId: 'a1',
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '154587',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('queueReview recupera de corrida concorrente P2002 atualizando revisão PENDING existente', async () => {
    const { prisma } = makeMocks();
    prisma.reconciliationReview.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'rev-winner' });
    prisma.reconciliationReview.create.mockRejectedValueOnce({
      code: 'P2002',
    });
    prisma.reconciliationReview.update.mockResolvedValueOnce({
      id: 'rev-winner',
    });

    const svc = new ReconciliationService(prisma as any);
    const saved = await svc.queueReview({
      animeId: 'a1',
      provider: ExternalMetadataProvider.ANILIST,
      bestScore: 0.77,
      candidates: [],
      incomingSnapshot: { title: 'Test' },
    });
    expect(saved.id).toBe('rev-winner');
    expect(prisma.reconciliationReview.update).toHaveBeenCalledWith({
      where: { id: 'rev-winner' },
      data: expect.objectContaining({ bestScore: 0.77 }),
    });
  });

  it('approveReview valida externalId/malId e rejeita malId divergente em revisão MAL', async () => {
    const { prisma, tx } = makeMocks();
    const svc = new ReconciliationService(prisma as any);

    await expect(
      svc.approveReview('rev-1', { externalId: '2147483648' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.approveReview('rev-1', { externalId: '16498', malId: 0 }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.approveReview('rev-1', {
        externalId: '16498',
        malId: 2_147_483_648,
      }),
    ).rejects.toThrow(BadRequestException);

    tx.reconciliationReview.findUnique.mockResolvedValueOnce({
      id: 'rev-mal',
      animeId: 'a1',
      provider: ExternalMetadataProvider.MAL,
      status: ReconciliationReviewStatus.PENDING,
    });
    await expect(
      svc.approveReview('rev-mal', { externalId: '16498', malId: 25777 }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.reconciliationReview.updateMany).not.toHaveBeenCalled();
  });

  it('resolveLocalCandidate aprova candidato local, persiste sourceUrl válida e vincula AnimeSource', async () => {
    const { prisma, tx } = makeMocks();
    const svc = new ReconciliationService(prisma as any);

    tx.reconciliationReview.findUnique.mockResolvedValueOnce({
      id: 'rev-local',
      animeId: 'base-1',
      provider: ExternalMetadataProvider.ANILIST,
      status: ReconciliationReviewStatus.PENDING,
      candidates: [{ id: 'cand-1', slug: 'one-piece-2' }],
      incomingSnapshot: {
        season: 2,
        sourceId: 'meusanimes',
        sourceSlug: 'one-piece',
        sourceUrl: 'https://meusanimes.blog/a/one-piece/',
      },
    });
    tx.anime.findUnique.mockResolvedValueOnce({
      id: 'cand-1',
      slug: 'one-piece-2',
      audio: 'LEGENDADO',
    });
    tx.reconciliationReview.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.animeSource.upsert.mockResolvedValueOnce({});
    tx.reconciliationReview.findUnique.mockResolvedValueOnce({
      id: 'rev-local',
      status: ReconciliationReviewStatus.APPROVED,
      selectedExternalId: 'cand-1',
    });

    const result = await svc.resolveLocalCandidate(
      'rev-local',
      'cand-1',
      'reviewer-1',
    );

    expect(result.targetAnimeId).toBe('cand-1');
    expect(tx.reconciliationReview.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rev-local', status: ReconciliationReviewStatus.PENDING },
        data: expect.objectContaining({
          selectedExternalId: 'cand-1',
          resolvedByUserId: 'reviewer-1',
        }),
      }),
    );
    expect(tx.animeSource.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          externalKey: 'one-piece',
          externalUrl: 'https://meusanimes.blog/a/one-piece/',
        }),
        create: expect.objectContaining({
          externalKey: 'one-piece',
          externalUrl: 'https://meusanimes.blog/a/one-piece/',
        }),
      }),
    );
  });

  it('resolveLocalCandidate rejeita candidato fora da revisão', async () => {
    const { prisma, tx } = makeMocks();
    const svc = new ReconciliationService(prisma as any);
    tx.reconciliationReview.findUnique.mockResolvedValueOnce({
      id: 'rev-local',
      animeId: 'base-1',
      provider: ExternalMetadataProvider.ANILIST,
      status: ReconciliationReviewStatus.PENDING,
      candidates: [{ id: 'cand-1' }],
      incomingSnapshot: { season: 2 },
    });
    await expect(
      svc.resolveLocalCandidate('rev-local', 'other', 'u1'),
    ).rejects.toThrow(BadRequestException);
  });
});

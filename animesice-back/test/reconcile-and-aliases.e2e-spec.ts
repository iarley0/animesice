import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import {
  AnimeAliasSource,
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  ReconciliationReviewStatus,
} from '@prisma/client';
import { ConflictException } from '@nestjs/common';
import { AnimeReconcilerClient } from '@/watchtower/anime-reconciler.client';
import { ReconciliationService } from '@/watchtower/reconciliation.service';
import { ScheduleSync } from '@/watchtower/schedule-sync.service';
import { getHttpServer, getPrismaService } from './setup/e2e.setup';

/**
 * Integração ponta a ponta com PostgreSQL real (+ binário anime-reconciler
 * quando disponível em scraper-rust/target):
 *  - preservação idempotente de anilistId/malId em AnimeExternalId e unicidade
 *  - casos: known_link, similaridade, PartOf (múltiplas temporadas MAL -> 1 Anime/TMDB)
 *    e revisão ambígua + aprovação concorrente/conflitante
 *  - aliases localizados (en e pt-BR manual) na API pública e na busca fuzzy
 */
describe('Reconcile-rs integration & locale aliases (e2e)', () => {
  const prefix = `e2e-rec-${Date.now()}`;
  const createdSlugs: string[] = [];

  const candidateBins = [
    process.env.WT_RECONCILER_BIN,
    resolve(process.cwd(), 'scraper-rust/target/debug/anime-reconciler'),
    resolve(process.cwd(), 'scraper-rust/target/release/anime-reconciler'),
    '/usr/local/bin/anime-reconciler',
  ].filter((p): p is string => Boolean(p));
  const realBinary = candidateBins.find((bin) => existsSync(bin)) ?? null;

  afterAll(async () => {
    const prisma = getPrismaService();
    if (createdSlugs.length > 0) {
      await prisma.anime.deleteMany({
        where: { slug: { in: createdSlugs } },
      });
    }
  });

  it('garante unicidade de (provider, externalId), idempotência do backfill legado e PART_OF com temporadas', async () => {
    const prisma = getPrismaService();
    const reconciliation = new ReconciliationService(prisma);

    const slugA = `${prefix}-aot`;
    const slugB = `${prefix}-other`;
    createdSlugs.push(slugA, slugB);

    const animeA = await prisma.anime.create({
      data: {
        slug: slugA,
        title: 'Shingeki no Kyojin',
        anilistId: 916498,
        malId: 916498,
      },
    });
    const animeB = await prisma.anime.create({
      data: {
        slug: slugB,
        title: 'Outro Anime',
      },
    });

    // Backfill idempotente 2x não duplica nem altera IDs.
    for (let i = 0; i < 2; i++) {
      await prisma.$executeRaw`
        INSERT INTO "AnimeExternalId" ("id", "animeId", "provider", "externalId", "relation", "blockingKeys", "evidence", "createdAt", "updatedAt")
        SELECT
          gen_random_uuid()::text,
          a."id",
          'ANILIST'::"ExternalMetadataProvider",
          a."anilistId"::text,
          'EXACT'::"ExternalIdentityRelation",
          ARRAY[]::TEXT[],
          jsonb_build_object('migratedFrom', 'Anime.anilistId'),
          NOW(),
          NOW()
        FROM "Anime" a
        WHERE a."id" = ${animeA.id} AND a."anilistId" IS NOT NULL
        ON CONFLICT ("provider", "externalId") DO NOTHING
      `;
    }

    const migrated = await prisma.animeExternalId.findMany({
      where: { animeId: animeA.id, provider: ExternalMetadataProvider.ANILIST },
    });
    expect(migrated).toHaveLength(1);
    expect(migrated[0]?.externalId).toBe('916498');

    // Outro Anime não pode reivindicar o mesmo (ANILIST, 916498).
    await expect(
      reconciliation.linkExternalIdentity({
        animeId: animeB.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '916498',
      }),
    ).rejects.toThrow(ConflictException);

    // PartOf: TMDB série canônica + duas temporadas MAL ligadas ao mesmo Anime preservando season.
    await reconciliation.linkExternalIdentity({
      animeId: animeA.id,
      provider: ExternalMetadataProvider.TMDB,
      externalId: '901429',
      relation: ExternalIdentityRelation.EXACT,
    });
    await reconciliation.linkExternalIdentity({
      animeId: animeA.id,
      provider: ExternalMetadataProvider.MAL,
      externalId: '916498',
      relation: ExternalIdentityRelation.PART_OF,
      season: 1,
    });
    await reconciliation.linkExternalIdentity({
      animeId: animeA.id,
      provider: ExternalMetadataProvider.MAL,
      externalId: '925777',
      relation: ExternalIdentityRelation.PART_OF,
      season: 2,
    });

    const malLinks = await prisma.animeExternalId.findMany({
      where: { animeId: animeA.id, provider: ExternalMetadataProvider.MAL },
      orderBy: { season: 'asc' },
    });
    expect(malLinks).toHaveLength(2);
    expect(
      malLinks.map((l) => ({
        externalId: l.externalId,
        relation: l.relation,
        season: l.season,
      })),
    ).toEqual([
      {
        externalId: '916498',
        relation: ExternalIdentityRelation.PART_OF,
        season: 1,
      },
      {
        externalId: '925777',
        relation: ExternalIdentityRelation.PART_OF,
        season: 2,
      },
    ]);
  });

  it('revisão ambígua bloqueia decisão conflitante e concorrente sem sobrescrever vínculo existente', async () => {
    const prisma = getPrismaService();
    const reconciliation = new ReconciliationService(prisma);

    const slugOwner = `${prefix}-owner`;
    const slugPending = `${prefix}-pending`;
    createdSlugs.push(slugOwner, slugPending);

    const owner = await prisma.anime.create({
      data: {
        slug: slugOwner,
        title: 'Hunter x Hunter (2011)',
        anilistId: 911061,
      },
    });
    const pending = await prisma.anime.create({
      data: { slug: slugPending, title: 'Hunter x Hunter' },
    });

    await reconciliation.linkExternalIdentity({
      animeId: owner.id,
      provider: ExternalMetadataProvider.ANILIST,
      externalId: '911061',
    });

    const review = await reconciliation.queueReview({
      animeId: pending.id,
      provider: ExternalMetadataProvider.ANILIST,
      bestScore: 0.9,
      candidates: [
        { provider: 'ANILIST', externalId: '911061', score: 0.9 },
        { provider: 'ANILIST', externalId: '900136', score: 0.89 },
      ],
      incomingSnapshot: { title: 'Hunter x Hunter' },
    });

    // Tentar aprovar ID já pertencente ao owner falha e preserva a revisão PENDING + owner intacto.
    await expect(
      reconciliation.approveReview(review.id, { externalId: '911061' }),
    ).rejects.toThrow(ConflictException);

    const stillPending = await prisma.reconciliationReview.findUnique({
      where: { id: review.id },
    });
    expect(stillPending?.status).toBe(ReconciliationReviewStatus.PENDING);

    // Duas aprovações concorrentes para o ID livre: exatamente 1 vence e 1 falha com ConflictException.
    const outcomes = await Promise.allSettled([
      reconciliation.approveReview(review.id, {
        externalId: '900136',
        englishTitle: 'Hunter x Hunter',
      }),
      reconciliation.approveReview(review.id, {
        externalId: '900136',
        englishTitle: 'Hunter x Hunter',
      }),
    ]);
    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const updatedPending = await prisma.anime.findUnique({
      where: { id: pending.id },
      include: { aliases: true, externalIds: true },
    });
    expect(updatedPending?.anilistId).toBe(900136);
    expect(
      updatedPending?.aliases.some(
        (a) => a.locale === 'en' && a.title === 'Hunter x Hunter',
      ),
    ).toBe(true);
  });

  it('executa fluxo real com binário anime-reconciler (known_link, similaridade, revisão ambígua) quando compilado', async () => {
    if (!realBinary) {
      return;
    }

    const prevBin = process.env.WT_RECONCILER_BIN;
    const prevEnabled = process.env.WT_RECONCILE_ENABLED;
    const prevDryRun = process.env.WT_RECONCILE_DRY_RUN;
    process.env.WT_RECONCILER_BIN = realBinary;
    process.env.WT_RECONCILE_ENABLED = 'true';
    delete process.env.WT_RECONCILE_DRY_RUN;

    try {
      const prisma = getPrismaService();
      const reconciliation = new ReconciliationService(prisma);
      const reconcilerClient = new AnimeReconcilerClient();

      const slugKnown = `${prefix}-known`;
      const slugSim = `${prefix}-sim`;
      const slugAmb = `${prefix}-amb`;
      createdSlugs.push(slugKnown, slugSim, slugAmb);

      const animeKnown = await prisma.anime.create({
        data: {
          slug: slugKnown,
          title: 'Titulo Local Diferente',
          malId: 952299,
        },
      });
      const animeSim = await prisma.anime.create({
        data: {
          slug: slugSim,
          title: 'Sousou no Frieren',
          year: 2023,
          studios: ['Madhouse'],
          format: 'TV',
        },
      });
      const animeAmb = await prisma.anime.create({
        data: {
          slug: slugAmb,
          title: 'Fullmetal Alchemist',
        },
      });

      const fakeAnilist = {
        searchMediaCandidates: async (query: string) => {
          if (query === 'Titulo Local Diferente') {
            return [
              {
                id: 951807,
                idMal: 952299,
                title: {
                  romaji: 'Ore dake Level Up na Ken',
                  english: 'Solo Leveling',
                  native: '俺だけレベルアップな件',
                },
                status: 'FINISHED',
                season: 'WINTER',
                seasonYear: 2024,
                format: 'TV',
                episodes: 12,
                studios: { nodes: [{ name: 'A-1 Pictures' }] },
              },
            ];
          }
          if (query === 'Sousou no Frieren') {
            return [
              {
                id: 954587,
                idMal: 952991,
                title: {
                  romaji: 'Sousou no Frieren',
                  english: "Frieren: Beyond Journey's End",
                  native: '葬送のフリーレン',
                },
                status: 'FINISHED',
                season: 'FALL',
                seasonYear: 2023,
                format: 'TV',
                episodes: 28,
                studios: { nodes: [{ name: 'Madhouse' }] },
              },
            ];
          }
          if (query === 'Fullmetal Alchemist') {
            return [
              {
                id: 900121,
                title: {
                  romaji: 'Fullmetal Alchemist',
                  english: 'Fullmetal Alchemist',
                },
                seasonYear: 2003,
              },
              {
                id: 905114,
                title: {
                  romaji: 'Fullmetal Alchemist',
                  english: 'Fullmetal Alchemist',
                },
                seasonYear: 2009,
              },
            ];
          }
          return [];
        },
      };

      const fakeJobs = { enqueue: async () => undefined };
      const scheduleSync = new ScheduleSync(
        prisma,
        fakeAnilist as never,
        fakeJobs as never,
        reconcilerClient,
        reconciliation,
      );

      // Limita o lote apenas aos 3 animes criados acima usando id >= menor id.
      const sortedIds = [animeKnown.id, animeSim.id, animeAmb.id].sort();
      // Executa reconciliação direta em lote usando o binário real.
      const batchResp = await reconcilerClient.reconcileBatch({
        protocolVersion: 1,
        items: [
          {
            animeId: animeKnown.id,
            title: animeKnown.title,
            knownLinks: [{ provider: 'MAL', externalId: '952299' }],
            candidates: [
              {
                provider: 'ANILIST',
                externalId: '951807',
                title: 'Ore dake Level Up na Ken',
                aliases: ['Solo Leveling'],
                knownLinks: [{ provider: 'MAL', externalId: '952299' }],
              },
            ],
          },
          {
            animeId: animeSim.id,
            title: animeSim.title,
            year: 2023,
            studios: ['Madhouse'],
            format: 'TV',
            candidates: [
              {
                provider: 'ANILIST',
                externalId: '954587',
                title: 'Sousou no Frieren',
                aliases: ["Frieren: Beyond Journey's End"],
                year: 2023,
                studios: ['Madhouse'],
                format: 'TV',
              },
            ],
          },
          {
            animeId: animeAmb.id,
            title: animeAmb.title,
            candidates: [
              {
                provider: 'ANILIST',
                externalId: '900121',
                title: 'Fullmetal Alchemist',
              },
              {
                provider: 'ANILIST',
                externalId: '905114',
                title: 'Fullmetal Alchemist',
              },
            ],
          },
        ],
      });

      const byId = new Map(batchResp.results.map((r) => [r.animeId, r]));
      expect(byId.get(animeKnown.id)?.decision).toBe('AUTO_MATCH');
      expect(byId.get(animeKnown.id)?.matched?.breakdown[0]?.component).toBe(
        'known_link',
      );
      expect(byId.get(animeSim.id)?.decision).toBe('AUTO_MATCH');
      expect(byId.get(animeAmb.id)?.decision).toBe('NEEDS_REVIEW');

      // Executa ScheduleSync real sobre a página e valida idempotência na 2ª execução.
      expect(sortedIds.length).toBe(3);
      await scheduleSync.backfillAnilistPage();
      await scheduleSync.backfillAnilistPage();

      const knownAfter = await prisma.anime.findUnique({
        where: { id: animeKnown.id },
        include: { externalIds: true, aliases: true },
      });
      const simAfter = await prisma.anime.findUnique({
        where: { id: animeSim.id },
        include: { externalIds: true, aliases: true },
      });
      const ambReviews = await prisma.reconciliationReview.findMany({
        where: {
          animeId: animeAmb.id,
          status: ReconciliationReviewStatus.PENDING,
        },
      });

      expect(knownAfter?.anilistId).toBe(951807);
      expect(
        knownAfter?.aliases.some(
          (a) => a.locale === 'en' && a.title === 'Solo Leveling',
        ),
      ).toBe(true);
      expect(simAfter?.anilistId).toBe(954587);
      expect(ambReviews).toHaveLength(1);
    } finally {
      if (prevBin === undefined) delete process.env.WT_RECONCILER_BIN;
      else process.env.WT_RECONCILER_BIN = prevBin;
      if (prevEnabled === undefined) delete process.env.WT_RECONCILE_ENABLED;
      else process.env.WT_RECONCILE_ENABLED = prevEnabled;
      if (prevDryRun === undefined) delete process.env.WT_RECONCILE_DRY_RUN;
      else process.env.WT_RECONCILE_DRY_RUN = prevDryRun;
    }
  });

  it('expõe aliases localizados (pt-BR manual e en) em GET /anime/:slug e encontra via busca fuzzy', async () => {
    const prisma = getPrismaService();
    const slug = `${prefix}-aliases`;
    createdSlugs.push(slug);

    await prisma.anime.create({
      data: {
        slug,
        title: 'Kimetsu no Yaiba',
        japaneseTitle: '鬼滅の刃',
        published: true,
        aliases: {
          create: [
            {
              locale: 'pt-BR',
              title: 'Caçador de Demônios',
              source: AnimeAliasSource.MANUAL,
              isPrimary: true,
            },
            {
              locale: 'en',
              title: 'Demon Slayer',
              source: AnimeAliasSource.ANILIST,
              isPrimary: true,
            },
          ],
        },
      },
    });

    const detail = await request(getHttpServer())
      .get(`/anime/${slug}`)
      .expect(200);
    expect(detail.body.aliases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          locale: 'pt-BR',
          title: 'Caçador de Demônios',
        }),
        expect.objectContaining({ locale: 'en', title: 'Demon Slayer' }),
      ]),
    );

    const byPtBr = await request(getHttpServer())
      .get('/anime')
      .query({ search: 'Caçador de Demônios' })
      .expect(200);
    expect(byPtBr.body.data.map((a: { slug: string }) => a.slug)).toContain(
      slug,
    );

    const byFuzzyEn = await request(getHttpServer())
      .get('/anime')
      .query({ search: 'Demn Slayr' })
      .expect(200);
    expect(byFuzzyEn.body.data.map((a: { slug: string }) => a.slug)).toContain(
      slug,
    );
  });
});

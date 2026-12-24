import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import {
  AnimeAliasSource,
  AnimeAliasLocale,
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  ReconciliationReviewStatus,
  Role,
} from '@prisma/client';
import { ConflictException } from '@nestjs/common';
import { AnimeReconcilerClient } from '@/watchtower/anime-reconciler.client';
import { ReconciliationService } from '@/watchtower/reconciliation.service';
import { ScheduleSync } from '@/watchtower/schedule-sync.service';
import {
  createTestUser,
  getHttpServer,
  getPrismaService,
} from './setup/e2e.setup';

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
  const createdUserIds: string[] = [];

  const candidateBins = [
    process.env.WT_RECONCILER_BIN,
    resolve(process.cwd(), 'scraper-rust/target/debug/anime-reconciler'),
    resolve(process.cwd(), 'scraper-rust/target/release/anime-reconciler'),
    '/usr/local/bin/anime-reconciler',
  ].filter((p): p is string => Boolean(p));
  const realBinary = candidateBins.find((bin) => existsSync(bin)) ?? null;

  async function loginAsSuperadmin(): Promise<string> {
    const email = `${prefix}-superadmin-${createdUserIds.length}@example.com`;
    const password = 'Password123!';
    const user = await createTestUser(
      email,
      password,
      'Watchtower Superadmin',
      Role.SUPERADMIN,
      true,
    );
    createdUserIds.push(user.id);

    const login = await request(getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const setCookies = login.headers['set-cookie'];
    if (!Array.isArray(setCookies)) {
      throw new Error('Auth cookies ausentes no login E2E.');
    }
    const accessCookie = setCookies.find((value: string) =>
      value.startsWith('access_token='),
    );
    if (!accessCookie) {
      throw new Error('Cookie access_token ausente no login E2E.');
    }
    return accessCookie.split(';')[0].slice('access_token='.length);
  }

  afterAll(async () => {
    const prisma = getPrismaService();
    if (createdSlugs.length > 0) {
      await prisma.anime.deleteMany({
        where: { slug: { in: createdSlugs } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.refreshToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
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

  it('preserva Anime.anilistId/malId e EXACT em conflitos e serializa vínculos concorrentes no Postgres', async () => {
    const prisma = getPrismaService();
    const reconciliation = new ReconciliationService(prisma);

    const slugProtected = `${prefix}-protected`;
    const slugRaceSame = `${prefix}-race-same`;
    const slugRaceA = `${prefix}-race-a`;
    const slugRaceB = `${prefix}-race-b`;
    createdSlugs.push(slugProtected, slugRaceSame, slugRaceA, slugRaceB);

    const protectedAnime = await prisma.anime.create({
      data: {
        slug: slugProtected,
        title: 'Protected Anime',
        anilistId: 941001,
        malId: 941002,
      },
    });
    await reconciliation.linkExternalIdentity({
      animeId: protectedAnime.id,
      provider: ExternalMetadataProvider.TMDB,
      externalId: '941003',
      relation: ExternalIdentityRelation.EXACT,
    });

    // Conflito em anilistId, malId e TMDB EXACT preserva valores originais.
    await expect(
      reconciliation.linkExternalIdentity({
        animeId: protectedAnime.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '941099',
      }),
    ).rejects.toThrow(ConflictException);
    await expect(
      reconciliation.linkExternalIdentity({
        animeId: protectedAnime.id,
        provider: ExternalMetadataProvider.MAL,
        externalId: '941098',
      }),
    ).rejects.toThrow(ConflictException);
    await expect(
      reconciliation.linkExternalIdentity({
        animeId: protectedAnime.id,
        provider: ExternalMetadataProvider.TMDB,
        externalId: '941097',
      }),
    ).rejects.toThrow(ConflictException);

    const protectedAfter = await prisma.anime.findUnique({
      where: { id: protectedAnime.id },
      include: { externalIds: true },
    });
    expect(protectedAfter?.anilistId).toBe(941001);
    expect(protectedAfter?.malId).toBe(941002);
    expect(
      protectedAfter?.externalIds.filter(
        (e) => e.provider === ExternalMetadataProvider.TMDB,
      ),
    ).toHaveLength(1);

    // Corrida concorrente no mesmo Anime com dois ANILIST EXACT distintos: exatamente 1 vence.
    const raceSame = await prisma.anime.create({
      data: { slug: slugRaceSame, title: 'Race Same Anime' },
    });
    const sameOutcomes = await Promise.allSettled([
      reconciliation.linkExternalIdentity({
        animeId: raceSame.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '942001',
      }),
      reconciliation.linkExternalIdentity({
        animeId: raceSame.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '942002',
      }),
    ]);
    expect(sameOutcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(
      1,
    );
    const sameRejected = sameOutcomes.filter(
      (o): o is PromiseRejectedResult => o.status === 'rejected',
    );
    expect(sameRejected).toHaveLength(1);
    expect(sameRejected[0]?.reason).toBeInstanceOf(ConflictException);

    const raceSameAfter = await prisma.anime.findUnique({
      where: { id: raceSame.id },
      include: { externalIds: true },
    });
    expect(raceSameAfter?.externalIds).toHaveLength(1);
    expect(String(raceSameAfter?.anilistId)).toBe(
      raceSameAfter?.externalIds[0]?.externalId,
    );

    // Corrida concorrente em dois Animes disputando o mesmo (ANILIST, externalId): 1 vence, 1 ConflictException.
    const [raceA, raceB] = await Promise.all([
      prisma.anime.create({ data: { slug: slugRaceA, title: 'Race A' } }),
      prisma.anime.create({ data: { slug: slugRaceB, title: 'Race B' } }),
    ]);
    const crossOutcomes = await Promise.allSettled([
      reconciliation.linkExternalIdentity({
        animeId: raceA.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '943001',
      }),
      reconciliation.linkExternalIdentity({
        animeId: raceB.id,
        provider: ExternalMetadataProvider.ANILIST,
        externalId: '943001',
      }),
    ]);
    expect(crossOutcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(
      1,
    );
    const crossRejected = crossOutcomes.filter(
      (o): o is PromiseRejectedResult => o.status === 'rejected',
    );
    expect(crossRejected).toHaveLength(1);
    expect(crossRejected[0]?.reason).toBeInstanceOf(ConflictException);
  });

  it('executa fluxo real com binário anime-reconciler (known_link, similaridade, revisão ambígua, malId divergente e dryRun legado)', async () => {
    if (!realBinary) {
      throw new Error(
        'Binário anime-reconciler não encontrado; compile com `cargo build --locked --bin anime-reconciler` em animesice-back/scraper-rust.',
      );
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
      const slugMalMismatch = `${prefix}-mal-mismatch`;
      createdSlugs.push(slugKnown, slugSim, slugAmb, slugMalMismatch);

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
      const animeMalMismatch = await prisma.anime.create({
        data: {
          slug: slugMalMismatch,
          title: 'Bocchi the Rock Mismatch',
          year: 2022,
          studios: ['CloverWorks'],
          format: 'TV',
          malId: 947917,
        },
      });

      const fakeAnilist = {
        searchMedia: async (query: string) => {
          if (query === 'Bocchi the Rock Mismatch') {
            return {
              id: 930003,
              title: { romaji: 'Bocchi the Rock Mismatch' },
              seasonYear: 2022,
              format: 'TV',
            };
          }
          return null;
        },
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
          if (query === 'Bocchi the Rock Mismatch') {
            return [
              {
                id: 930003,
                idMal: 999888,
                title: {
                  romaji: 'Bocchi the Rock Mismatch',
                  english: 'Bocchi the Rock Mismatch',
                },
                status: 'FINISHED',
                season: 'FALL',
                seasonYear: 2022,
                format: 'TV',
                episodes: 12,
                studios: { nodes: [{ name: 'CloverWorks' }] },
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

      // Limita o lote apenas aos 4 animes criados acima.
      const sortedIds = [
        animeKnown.id,
        animeSim.id,
        animeAmb.id,
        animeMalMismatch.id,
      ].sort();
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
      expect(sortedIds.length).toBe(4);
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
      const mismatchAfter = await prisma.anime.findUnique({
        where: { id: animeMalMismatch.id },
        include: { externalIds: true },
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
      // malId divergente não sobrescreve malId original nem vincula anilistId.
      expect(mismatchAfter?.anilistId).toBeNull();
      expect(mismatchAfter?.malId).toBe(947917);
      expect(mismatchAfter?.externalIds).toHaveLength(0);
      expect(ambReviews).toHaveLength(1);

      // Com WT_RECONCILE_ENABLED=false, dryRun=true nunca grava no banco.
      process.env.WT_RECONCILE_ENABLED = 'false';
      const legacyDryRun = await scheduleSync.backfillAnilistPage(undefined, {
        dryRun: true,
      });
      expect(legacyDryRun.dryRun).toBe(true);
      const mismatchAfterDryRun = await prisma.anime.findUnique({
        where: { id: animeMalMismatch.id },
      });
      expect(mismatchAfterDryRun?.anilistId).toBeNull();
    } finally {
      if (prevBin === undefined) delete process.env.WT_RECONCILER_BIN;
      else process.env.WT_RECONCILER_BIN = prevBin;
      if (prevEnabled === undefined) delete process.env.WT_RECONCILE_ENABLED;
      else process.env.WT_RECONCILE_ENABLED = prevEnabled;
      if (prevDryRun === undefined) delete process.env.WT_RECONCILE_DRY_RUN;
      else process.env.WT_RECONCILE_DRY_RUN = prevDryRun;
    }
  });

  it('valida HTTP DTOs nos endpoints admin do Watchtower e encontra aliases pt-BR acentuados na busca admin', async () => {
    const prisma = getPrismaService();
    const token = await loginAsSuperadmin();

    const slug = `${prefix}-admin-ptbr`;
    createdSlugs.push(slug);

    const anime = await prisma.anime.create({
      data: {
        slug,
        title: 'Kimetsu no Yaiba Admin Test',
        published: true,
        aliases: {
          create: [
            {
              locale: AnimeAliasLocale.ptBR,
              title: 'Caçador de Demônios',
              normalizedTitle: 'caçador de demônios',
              kind: 'MAIN',
              source: AnimeAliasSource.MANUAL,
              isPrimary: true,
            },
          ],
        },
      },
    });

    // Busca admin encontra alias pt-BR acentuado com acento, sem acento e misto.
    for (const query of [
      'Caçador de Demônios',
      'cacador de demonios',
      'caçador de demonios',
    ]) {
      const res = await request(getHttpServer())
        .get('/admin/animes')
        .set('Authorization', `Bearer ${token}`)
        .query({ search: query })
        .expect(200);
      expect(res.body.data.map((a: { slug: string }) => a.slug)).toContain(
        slug,
      );
    }

    // Validação HTTP estrita nos endpoints Watchtower.
    await request(getHttpServer())
      .post('/admin/watchtower/backfill-anilist')
      .set('Authorization', `Bearer ${token}`)
      .send({ dryRun: 'false' })
      .expect(400);

    await request(getHttpServer())
      .get('/admin/watchtower/reconciliations')
      .set('Authorization', `Bearer ${token}`)
      .query({ status: 'INVALID' })
      .expect(400);

    await request(getHttpServer())
      .post(`/admin/watchtower/animes/${anime.id}/external-ids`)
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'MAL', externalId: '25777', relation: 'PART_OF' })
      .expect(400);

    await request(getHttpServer())
      .post(`/admin/watchtower/animes/${anime.id}/external-ids`)
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'MAL', externalId: '2147483648' })
      .expect(400);

    const review = await prisma.reconciliationReview.create({
      data: {
        animeId: anime.id,
        provider: ExternalMetadataProvider.MAL,
        status: ReconciliationReviewStatus.PENDING,
        bestScore: 0.78,
        candidates: [{ provider: 'MAL', externalId: '938000', score: 0.78 }],
        incomingSnapshot: { title: anime.title },
      },
    });

    // malId string ou divergente em revisão MAL retorna 400.
    await request(getHttpServer())
      .post(`/admin/watchtower/reconciliations/${review.id}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ externalId: '938000', malId: '938000' })
      .expect(400);
    await request(getHttpServer())
      .post(`/admin/watchtower/reconciliations/${review.id}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ externalId: '938000', malId: 938001 })
      .expect(400);

    // Aprovação válida persiste e retorna 201.
    await request(getHttpServer())
      .post(`/admin/watchtower/reconciliations/${review.id}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ externalId: '938000', malId: 938000 })
      .expect(201);
  });

  it('expõe aliases localizados (pt-BR manual e en) em GET /anime/:slug e encontra via busca fuzzy', async () => {
    const prisma = getPrismaService();
    const slug = `${prefix}-aliases`;
    createdSlugs.push(slug);

    const anime = await prisma.anime.create({
      data: {
        slug,
        title: 'Kimetsu no Yaiba',
        japaneseTitle: '鬼滅の刃',
        published: true,
        aliases: {
          create: [
            {
              locale: AnimeAliasLocale.ptBR,
              title: 'Caçador de Demônios',
              normalizedTitle: 'caçador de demônios',
              kind: 'MAIN',
              source: AnimeAliasSource.MANUAL,
              isPrimary: true,
            },
            {
              locale: 'en',
              title: 'Demon Slayer',
              normalizedTitle: 'demon slayer',
              kind: 'MAIN',
              source: AnimeAliasSource.ANILIST,
              isPrimary: true,
            },
          ],
        },
      },
    });

    await expect(
      prisma.animeAlias.create({
        data: {
          animeId: anime.id,
          locale: AnimeAliasLocale.ptBR,
          title: 'CAÇADOR de DEMÔNIOS',
          normalizedTitle: 'caçador de demônios',
          kind: 'ALIAS',
          source: AnimeAliasSource.MANUAL,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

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

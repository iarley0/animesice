import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  ReconciliationReviewStatus,
} from '@prisma/client';
import request from 'supertest';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { CatalogScanner } from './catalog-scanner.service';
import { JobsService } from './jobs.service';
import { ReconciliationService } from './reconciliation.service';
import { ReleaseMonitor } from './release-monitor.service';
import { RepairWorker } from './repair-worker.service';
import { ScheduleSync } from './schedule-sync.service';
import { SeasonDiscovery } from './season-discovery.service';
import { WatchtowerController } from './watchtower.controller';

function makeMocks() {
  return {
    prisma: {
      anime: { findUnique: jest.fn() },
      episode: { findMany: jest.fn() },
      watchtowerSourceHealth: { findMany: jest.fn(), upsert: jest.fn() },
      watchtowerJob: {
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
        findMany: jest.fn(),
        groupBy: jest.fn(),
        count: jest.fn(),
      },
    },
    jobs: { stats: jest.fn(), enqueue: jest.fn(), enqueueMany: jest.fn() },
    release: { checkOne: jest.fn(), checkAll: jest.fn() },
    season: { discover: jest.fn() },
    repair: { sweep: jest.fn() },
    catalog: { scanAll: jest.fn() },
    schedule: { backfillAnilist: jest.fn(), syncSchedules: jest.fn() },
    reconciliation: {
      listReviews: jest.fn(),
      getReview: jest.fn(),
      approveReview: jest.fn(),
      resolveLocalCandidate: jest.fn(),
      rejectReview: jest.fn(),
      linkExternalIdentity: jest.fn(),
    },
  };
}

describe('WatchtowerController', () => {
  let controller: WatchtowerController;
  let m: ReturnType<typeof makeMocks>;

  beforeEach(() => {
    m = makeMocks();
    controller = new WatchtowerController(
      m.prisma as any,
      m.jobs as any,
      m.release as any,
      m.season as any,
      m.repair as any,
      m.catalog as any,
      m.schedule as any,
      m.reconciliation as any,
    );
    jest.clearAllMocks();
  });

  describe('status', () => {
    it('retorna stats das jobs e fontes', async () => {
      m.jobs.stats.mockResolvedValue({ PENDING: 5 });
      m.prisma.watchtowerSourceHealth.findMany.mockResolvedValue([
        { sourceId: 'animefire', disabled: false },
      ]);

      const jobs = [{ id: 'job-1', status: 'DEAD', type: 'DISCOVER_SEASON' }];
      const runningJobs = [
        {
          id: 'job-run',
          type: 'EXTRACT_EPISODE',
          dedupeKey: 'extract:a1:1:1',
          priority: 10,
          attempts: 0,
          maxAttempts: 3,
          lockedBy: 'node-1',
          lockedAt: new Date(),
          payload: { slug: 'bleach' },
        },
      ];
      m.prisma.watchtowerJob.findMany
        .mockResolvedValueOnce(jobs)
        .mockResolvedValueOnce(runningJobs);
      m.prisma.watchtowerJob.groupBy.mockResolvedValue([
        { type: 'EXTRACT_EPISODE', status: 'PENDING', _count: 4 },
        { type: 'REPAIR_EPISODE', status: 'DONE', _count: 2 },
      ]);
      m.prisma.watchtowerJob.count.mockResolvedValue(30);

      const result = await controller.status();
      expect(result).toMatchObject({
        retryableJobs: jobs,
        byTypeStatus: {
          EXTRACT_EPISODE: { PENDING: 4 },
          REPAIR_EPISODE: { DONE: 2 },
        },
        doneLast15Min: 30,
        donePerMinLast15Min: 2,
        runningJobs,
      });
      expect(m.prisma.watchtowerJob.findMany).toHaveBeenNthCalledWith(1, {
        where: { status: { in: ['DEAD', 'FAILED'] } },
        select: { id: true, type: true, status: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      });
      expect(result.jobs).toEqual({ PENDING: 5 });
      expect(result.sources).toHaveLength(1);
    });
  });

  describe('listJobs', () => {
    it('lista jobs paginados com filtros', async () => {
      m.prisma.watchtowerJob.findMany.mockResolvedValue([{ id: 'j1' }]);
      m.prisma.watchtowerJob.count.mockResolvedValue(1);
      const res = await controller.listJobs({
        status: 'DEAD',
        type: 'REPAIR_EPISODE',
        search: 'bleach',
        page: 2,
        limit: 10,
      });
      expect(res).toEqual({
        data: [{ id: 'j1' }],
        meta: { total: 1, page: 2, limit: 10, totalPages: 1 },
      });
      expect(m.prisma.watchtowerJob.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: {
            status: 'DEAD',
            type: 'REPAIR_EPISODE',
            OR: [
              { dedupeKey: { contains: 'bleach', mode: 'insensitive' } },
              { payload: { path: ['slug'], string_contains: 'bleach' } },
            ],
          },
        }),
      );
    });
  });

  describe('prioritizeJob e deleteJob', () => {
    it('prioriza job com MANUAL_URGENT', async () => {
      m.prisma.watchtowerJob.updateMany.mockResolvedValue({ count: 1 });
      await expect(controller.prioritizeJob('j1')).resolves.toEqual({
        ok: true,
      });
      expect(m.prisma.watchtowerJob.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'j1', status: { not: 'RUNNING' } },
          data: expect.objectContaining({
            priority: 10,
            status: 'PENDING',
            attempts: 0,
          }),
        }),
      );
    });

    it('remove job', async () => {
      m.prisma.watchtowerJob.deleteMany.mockResolvedValue({ count: 1 });
      await expect(controller.deleteJob('j1')).resolves.toEqual({ ok: true });
    });
  });

  describe('bulkJobs', () => {
    it('executa purge-dead, cancel-pending-by-type e retry-dead-by-slug', async () => {
      m.prisma.watchtowerJob.deleteMany.mockResolvedValue({ count: 5 });
      await expect(
        controller.bulkJobs({ action: 'purge-dead' }),
      ).resolves.toEqual({ action: 'purge-dead', count: 5 });

      m.prisma.watchtowerJob.deleteMany.mockResolvedValue({ count: 3 });
      await expect(
        controller.bulkJobs({
          action: 'cancel-pending-by-type',
          type: 'SCAN_CATALOG',
        }),
      ).resolves.toEqual({
        action: 'cancel-pending-by-type',
        type: 'SCAN_CATALOG',
        count: 3,
      });

      m.prisma.watchtowerJob.updateMany.mockResolvedValue({ count: 2 });
      await expect(
        controller.bulkJobs({
          action: 'retry-dead-by-slug',
          slug: 'bleach',
        }),
      ).resolves.toEqual({
        action: 'retry-dead-by-slug',
        slug: 'bleach',
        count: 2,
      });
    });

    it('valida erros e argumentos obrigatórios em bulkJobs', async () => {
      await expect(
        controller.bulkJobs({ action: 'cancel-pending-by-type' }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        controller.bulkJobs({ action: 'retry-dead-by-slug' }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        controller.bulkJobs({ action: 'unknown' as any }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('fixAnime', () => {
    it('retorna 404 quando anime não existe', async () => {
      m.prisma.anime.findUnique.mockResolvedValue(null);
      await expect(controller.fixAnime('inexistente')).rejects.toMatchObject({
        status: 404,
      });
    });

    it('enfileira scan e repair urgentes com force e bypassBackpressure', async () => {
      m.prisma.anime.findUnique.mockResolvedValue({
        id: 'a1',
        slug: 'bleach',
      });
      m.prisma.episode.findMany.mockResolvedValue([
        { season: 1, number: 2, sources: [] },
      ]);
      const res = await controller.fixAnime('bleach', { mode: 'both' });
      expect(res).toEqual({
        anime: 'bleach',
        scanQueued: true,
        repairEnqueued: 1,
      });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SCAN_CATALOG',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
      expect(m.jobs.enqueueMany).toHaveBeenCalledWith([
        expect.objectContaining({
          type: 'REPAIR_EPISODE',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      ]);
    });

    it('enfileira reparo de episódio específico mesmo sem row prévia', async () => {
      m.prisma.anime.findUnique.mockResolvedValue({
        id: 'a1',
        slug: 'bleach',
      });
      m.prisma.episode.findMany.mockResolvedValue([]);
      const res = await controller.fixAnime('bleach', {
        mode: 'repair',
        episodeNumber: 5,
        season: 2,
      });
      expect(res).toEqual({
        anime: 'bleach',
        scanQueued: false,
        repairEnqueued: 1,
      });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'REPAIR_EPISODE',
          dedupeKey: 'repair:a1:2:5',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
    });

    it('cobre falha de banco em prioritizeJob e deleteJob', async () => {
      m.prisma.watchtowerJob.updateMany.mockRejectedValueOnce(new Error('db'));
      await expect(controller.prioritizeJob('j1')).resolves.toEqual({
        ok: false,
      });
      m.prisma.watchtowerJob.deleteMany.mockRejectedValueOnce(new Error('db'));
      await expect(controller.deleteJob('j1')).resolves.toEqual({ ok: false });
    });
  });

  describe('check', () => {
    it('retorna erro quando anime não encontrado', async () => {
      m.prisma.anime.findUnique.mockResolvedValue(null);
      await expect(controller.check('not-found')).rejects.toMatchObject({
        status: 404,
      });
    });

    it('chama release.checkOne quando anime existe', async () => {
      m.prisma.anime.findUnique.mockResolvedValue({ id: 'a1', title: 'Test' });
      m.release.checkOne.mockResolvedValue(3);
      const result = await controller.check('test');
      expect(result).toEqual({ anime: 'Test', enqueued: 3 });
    });

    it('usa slug como fallback quando title é nulo ou vazio', async () => {
      m.prisma.anime.findUnique.mockResolvedValue({ id: 'a2', title: null });
      m.release.checkOne.mockResolvedValue(1);
      await expect(controller.check('meu-anime')).resolves.toEqual({
        anime: 'meu-anime',
        enqueued: 1,
      });

      m.prisma.anime.findUnique.mockResolvedValue({ id: 'a3', title: '   ' });
      m.release.checkOne.mockResolvedValue(0);
      await expect(controller.check('outro-anime')).resolves.toEqual({
        anime: 'outro-anime',
        enqueued: 0,
      });
    });
  });

  describe('retry', () => {
    it('retorna ok true quando job é reenfileirado', async () => {
      m.prisma.watchtowerJob.updateMany.mockResolvedValue({ count: 1 });
      const result = await controller.retry('job-1');
      expect(result).toEqual({ ok: true });
    });

    it('retorna ok false quando job não encontrado', async () => {
      m.prisma.watchtowerJob.updateMany.mockResolvedValue({ count: 0 });
      const result = await controller.retry('job-x');
      expect(result).toEqual({ ok: false });
    });

    it('retorna ok false quando updateMany falha', async () => {
      m.prisma.watchtowerJob.updateMany.mockRejectedValue(
        new Error('db error'),
      );
      const result = await controller.retry('job-err');
      expect(result).toEqual({ ok: false });
    });
  });

  describe('toggle', () => {
    it('faz upsert na source health', async () => {
      m.prisma.watchtowerSourceHealth.upsert.mockResolvedValue({});
      const result = await controller.toggle('src-1', { disabled: true });
      expect(result).toEqual({ sourceId: 'src-1', disabled: true });
    });
  });

  describe('discover', () => {
    it('chama season.discover e retorna count', async () => {
      m.season.discover.mockResolvedValue(5);
      const result = await controller.discover();
      expect(result).toEqual({ created: 5 });
    });
  });

  describe('repairSweep', () => {
    it('enfileira varredura de reparo assíncrona', async () => {
      const result = await controller.repairSweep();
      expect(result).toEqual({ queued: true, slug: null });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'REPAIR_SWEEP',
          dedupeKey: 'repair-sweep',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
    });

    it('enfileira varredura de reparo filtrada por slug', async () => {
      const result = await controller.repairSweep({ slug: 'bleach' });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'REPAIR_SWEEP',
          dedupeKey: 'repair-sweep:bleach',
          payload: { slug: 'bleach' },
        }),
      );
      expect(result).toEqual({ queued: true, slug: 'bleach' });
    });
  });

  describe('scanAll', () => {
    it('enfileira scanAll com force=false por padrão', async () => {
      const result = await controller.scanAll();
      expect(result).toEqual({ queued: true, force: false });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SCAN_CATALOG',
          dedupeKey: 'scan-all',
          payload: { force: false },
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
    });

    it('enfileira scanAll com force=true quando body.force=true', async () => {
      const result = await controller.scanAll({ force: true });
      expect(result).toEqual({ queued: true, force: true });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: { force: true },
        }),
      );
    });
  });

  describe('backfillAnilist', () => {
    it('enfileira backfillAnilist', async () => {
      const result = await controller.backfillAnilist();
      expect(result).toEqual({ queued: true });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'BACKFILL_ANILIST',
          dedupeKey: 'backfill-anilist',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
    });
  });

  describe('syncSchedules', () => {
    it('enfileira syncSchedules', async () => {
      const result = await controller.syncSchedules();
      expect(result).toEqual({ queued: true });
      expect(m.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SYNC_SCHEDULES',
          dedupeKey: 'sync-schedules',
          priority: 10,
          force: true,
          bypassBackpressure: true,
        }),
      );
    });
  });

  describe('reconciliations', () => {
    it('lista, aprova, rejeita revisões e vincula externalId PART_OF', async () => {
      m.reconciliation.listReviews.mockResolvedValue({
        data: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
      await controller.listReconciliations({
        status: ReconciliationReviewStatus.PENDING,
        provider: ExternalMetadataProvider.ANILIST,
        page: 1,
        limit: 10,
      });
      expect(m.reconciliation.listReviews).toHaveBeenCalledWith({
        status: 'PENDING',
        provider: 'ANILIST',
        page: 1,
        limit: 10,
      });

      m.reconciliation.approveReview.mockResolvedValue({
        review: { id: 'r1', status: 'APPROVED' },
      });
      await controller.approveReconciliation(
        'r1',
        { externalId: '16498', relation: ExternalIdentityRelation.EXACT },
        { user: { id: 'admin-1' } } as any,
      );
      expect(m.reconciliation.approveReview).toHaveBeenCalledWith(
        'r1',
        expect.objectContaining({ externalId: '16498', relation: 'EXACT' }),
        'admin-1',
      );

      m.reconciliation.rejectReview.mockResolvedValue({
        id: 'r1',
        status: 'REJECTED',
      });
      await controller.rejectReconciliation('r1', { reason: 'incorreto' }, {
        user: { id: 'admin-1' },
      } as any);
      expect(m.reconciliation.rejectReview).toHaveBeenCalledWith(
        'r1',
        'incorreto',
        'admin-1',
      );

      m.reconciliation.linkExternalIdentity.mockResolvedValue({ id: 'ext-1' });
      await controller.linkExternalId('anime-1', {
        provider: ExternalMetadataProvider.MAL,
        externalId: '25777',
        relation: ExternalIdentityRelation.PART_OF,
        season: 2,
      });
      expect(m.reconciliation.linkExternalIdentity).toHaveBeenCalledWith({
        animeId: 'anime-1',
        provider: 'MAL',
        externalId: '25777',
        relation: 'PART_OF',
        season: 2,
      });
    });
  });

  describe('HTTP ValidationPipe (strict DTOs)', () => {
    let app: INestApplication;
    let httpMocks: ReturnType<typeof makeMocks>;

    beforeAll(async () => {
      httpMocks = makeMocks();
      const moduleRef = await Test.createTestingModule({
        controllers: [WatchtowerController],
        providers: [
          { provide: PrismaService, useValue: httpMocks.prisma },
          { provide: JobsService, useValue: httpMocks.jobs },
          { provide: ReleaseMonitor, useValue: httpMocks.release },
          { provide: SeasonDiscovery, useValue: httpMocks.season },
          { provide: RepairWorker, useValue: httpMocks.repair },
          { provide: CatalogScanner, useValue: httpMocks.catalog },
          { provide: ScheduleSync, useValue: httpMocks.schedule },
          {
            provide: ReconciliationService,
            useValue: httpMocks.reconciliation,
          },
        ],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate: (ctx: ExecutionContext) => {
            const req = ctx.switchToHttp().getRequest();
            req.user = {
              id: 'superadmin-1',
              role: req.headers['x-test-role'] ?? 'SUPERADMIN',
            };
            return true;
          },
        })
        .compile();

      app = moduleRef.createNestApplication();
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
          transformOptions: { enableImplicitConversion: true },
        }),
      );
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('enfileira a descoberta manual sem aguardar o AniList quando o worker está ativo', async () => {
      const env = jest.replaceProperty(process, 'env', {
        ...process.env,
        WATCHTOWER_ENABLED: 'true',
      });
      try {
        await request(app.getHttpServer())
          .post('/admin/watchtower/discover?queue=true')
          .expect(201, { queued: true });
        expect(httpMocks.jobs.enqueue).toHaveBeenCalledWith({
          type: 'DISCOVER_SEASON',
          dedupeKey: 'discover-season',
          payload: {},
          priority: 65,
        });
        expect(httpMocks.season.discover).not.toHaveBeenCalled();
      } finally {
        env.restore();
      }
    });

    it('continua a sincronização manual pelo cursor da página anterior', async () => {
      await request(app.getHttpServer())
        .post('/admin/watchtower/sync-schedules')
        .send({ afterId: 'last' })
        .expect(201, { queued: true });
      expect(httpMocks.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SYNC_SCHEDULES',
          payload: { afterId: 'last' },
        }),
      );
      await request(app.getHttpServer())
        .post('/admin/watchtower/sync-schedules')
        .send({ afterId: 10 })
        .expect(400);
    });

    it('POST /admin/watchtower/backfill-anilist valida dryRun como booleano estrito', async () => {
      await request(app.getHttpServer())
        .post('/admin/watchtower/backfill-anilist')
        .send({ dryRun: true })
        .expect(201)
        .expect({ queued: true });
      expect(httpMocks.jobs.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'BACKFILL_ANILIST',
          payload: { dryRun: true },
        }),
      );

      for (const badBody of [
        { dryRun: 'true' },
        { dryRun: 'false' },
        { dryRun: 1 },
        { dryRun: 0 },
        { dryRun: null },
        { dryRun: true, extra: 'nope' },
      ]) {
        await request(app.getHttpServer())
          .post('/admin/watchtower/backfill-anilist')
          .send(badBody)
          .expect(400);
      }
      expect(httpMocks.jobs.enqueue).toHaveBeenCalledTimes(1);
    });

    it('valida payloads de toggle, scan-all e repair com tipos/limites estritos', async () => {
      httpMocks.prisma.watchtowerSourceHealth.upsert.mockResolvedValue({});
      await request(app.getHttpServer())
        .post('/admin/watchtower/sources/meusanimes/toggle')
        .send({ disabled: 'false' })
        .expect(400);
      await request(app.getHttpServer())
        .post('/admin/watchtower/sources/meusanimes/toggle')
        .send({})
        .expect(400);
      await request(app.getHttpServer())
        .post('/admin/watchtower/sources/meusanimes/toggle')
        .send({ disabled: true })
        .expect(201);

      await request(app.getHttpServer())
        .post('/admin/watchtower/scan-all')
        .send({ force: 'true' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/admin/watchtower/repair')
        .send({ slug: '   ' })
        .expect(400);
      await request(app.getHttpServer())
        .post('/admin/watchtower/repair')
        .send({ slug: 'a'.repeat(201) })
        .expect(400);
    });

    it('GET /admin/watchtower/reconciliations valida enums, page e limit na query', async () => {
      httpMocks.reconciliation.listReviews.mockResolvedValue({
        data: [],
        meta: { total: 0, page: 2, limit: 50, totalPages: 0 },
      });

      await request(app.getHttpServer())
        .get('/admin/watchtower/reconciliations')
        .query({
          status: 'pending',
          provider: 'anilist',
          page: '2',
          limit: '50',
        })
        .expect(200);
      expect(httpMocks.reconciliation.listReviews).toHaveBeenCalledWith({
        status: 'PENDING',
        provider: 'ANILIST',
        page: 2,
        limit: 50,
      });

      for (const badQuery of [
        { status: 'INVALID' },
        { provider: 'KITSU' },
        { page: '0' },
        { page: 'abc' },
        { page: '1.5' },
        { limit: '0' },
        { limit: '101' },
        { unknownParam: '1' },
      ]) {
        await request(app.getHttpServer())
          .get('/admin/watchtower/reconciliations')
          .query(badQuery)
          .expect(400);
      }
      expect(httpMocks.reconciliation.listReviews).toHaveBeenCalledTimes(1);
    });

    it('protege a fila e valida o candidato antes da resolução local', async () => {
      const path = '/admin/watchtower/reconciliations';
      const local = path + '/r1/resolve-local';
      const http = request(app.getHttpServer());
      await http.get(path).set('x-test-role', 'ADMIN').expect(403);
      await http
        .post(local)
        .set('x-test-role', 'ADMIN')
        .send({ candidateAnimeId: 'a2' })
        .expect(403);
      for (const candidateAnimeId of [undefined, ' ', 17, 'a'.repeat(121)]) {
        await http.post(local).send({ candidateAnimeId }).expect(400);
      }
      expect(
        httpMocks.reconciliation.resolveLocalCandidate,
      ).not.toHaveBeenCalled();
      await http.post(local).send({ candidateAnimeId: ' a2 ' }).expect(201);
      expect(
        httpMocks.reconciliation.resolveLocalCandidate,
      ).toHaveBeenCalledWith('r1', 'a2', 'superadmin-1');
    });

    it('POST /admin/watchtower/reconciliations/:id/approve valida externalId, relation, season, malId e englishTitle', async () => {
      httpMocks.reconciliation.approveReview.mockResolvedValue({
        review: { id: 'r1', status: 'APPROVED' },
        externalLink: { id: 'ext-1' },
      });

      await request(app.getHttpServer())
        .post('/admin/watchtower/reconciliations/r1/approve')
        .send({
          externalId: '16498',
          relation: 'exact',
          malId: 16498,
          englishTitle: 'Attack on Titan',
        })
        .expect(201);
      expect(httpMocks.reconciliation.approveReview).toHaveBeenCalledWith(
        'r1',
        {
          externalId: '16498',
          relation: 'EXACT',
          season: undefined,
          malId: 16498,
          englishTitle: 'Attack on Titan',
        },
        'superadmin-1',
      );

      for (const badBody of [
        {},
        { externalId: 16498 },
        { externalId: '0' },
        { externalId: '0123' },
        { externalId: 'abc' },
        { externalId: '2147483648' },
        { externalId: '16498', relation: 'INVALID' },
        { externalId: '16498', relation: 'PART_OF' },
        { externalId: '16498', relation: 'PART_OF', season: null },
        { externalId: '16498', relation: 'PART_OF', season: '2' },
        { externalId: '16498', relation: 'PART_OF', season: 0 },
        { externalId: '16498', malId: '16498' },
        { externalId: '16498', malId: 0 },
        { externalId: '16498', malId: 1.5 },
        { externalId: '16498', malId: 2_147_483_648 },
        { externalId: '16498', englishTitle: '   ' },
        { externalId: '16498', englishTitle: 123 },
        { externalId: '16498', englishTitle: 'a'.repeat(301) },
        { externalId: '16498', unexpected: true },
      ]) {
        await request(app.getHttpServer())
          .post('/admin/watchtower/reconciliations/r1/approve')
          .send(badBody)
          .expect(400);
      }
      expect(httpMocks.reconciliation.approveReview).toHaveBeenCalledTimes(1);
    });

    it('POST /admin/watchtower/reconciliations/:id/reject e external-ids validam tipo, enum, externalId e limites', async () => {
      httpMocks.reconciliation.rejectReview.mockResolvedValue({
        id: 'r1',
        status: 'REJECTED',
      });
      await request(app.getHttpServer())
        .post('/admin/watchtower/reconciliations/r1/reject')
        .send({ reason: 123 })
        .expect(400);
      await request(app.getHttpServer())
        .post('/admin/watchtower/reconciliations/r1/reject')
        .send({ reason: 'a'.repeat(501) })
        .expect(400);
      await request(app.getHttpServer())
        .post('/admin/watchtower/reconciliations/r1/reject')
        .send({ reason: 'falso positivo' })
        .expect(201);

      httpMocks.reconciliation.linkExternalIdentity.mockResolvedValue({
        id: 'ext-1',
      });
      for (const badBody of [
        { provider: 'UNKNOWN', externalId: '123' },
        { provider: 'MAL', externalId: 25777 },
        { provider: 'MAL', externalId: '999999999999' },
        { provider: 'MAL', externalId: '25777', relation: 'PART_OF' },
        {
          provider: 'MAL',
          externalId: '25777',
          relation: 'PART_OF',
          season: 1001,
        },
      ]) {
        await request(app.getHttpServer())
          .post('/admin/watchtower/animes/anime-1/external-ids')
          .send(badBody)
          .expect(400);
      }

      await request(app.getHttpServer())
        .post('/admin/watchtower/animes/anime-1/external-ids')
        .send({
          provider: 'mal',
          externalId: '25777',
          relation: 'part_of',
          season: 2,
        })
        .expect(201);
      expect(
        httpMocks.reconciliation.linkExternalIdentity,
      ).toHaveBeenCalledWith({
        animeId: 'anime-1',
        provider: 'MAL',
        externalId: '25777',
        relation: 'PART_OF',
        season: 2,
      });
    });
  });
});

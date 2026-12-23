/**
 * WatchtowerController — endpoints admin do Watchtower (guard SUPERADMIN).
 *
 * Rotas:
 *  GET  /admin/watchtower/status      → stats fila + health fontes
 *  POST /admin/watchtower/check/:slug  → força release-check de um anime
 *  POST /admin/watchtower/jobs/:id/retry → reenfileira job DEAD/FAILED
 *  POST /admin/watchtower/sources/:id/toggle → liga/desliga fonte
 *  POST /admin/watchtower/discover    → força season discovery
 *  POST /admin/watchtower/repair      → força repair sweep
 *  GET  /admin/watchtower/reconciliations → lista fila de revisão manual
 *  GET  /admin/watchtower/reconciliations/:id → detalhes de revisão
 *  POST /admin/watchtower/reconciliations/:id/approve → aprova vínculo em transação
 *  POST /admin/watchtower/reconciliations/:id/reject → rejeita sugestão sem alterar Anime
 *  POST /admin/watchtower/animes/:animeId/external-ids → registra vínculo EXACT/PART_OF
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Optional,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { PrismaService } from '@/prisma/prisma.service';
import { JOB_TYPE, PRIORITY } from './watchtower.types';
import { JobsService } from './jobs.service';
import { ReleaseMonitor } from './release-monitor.service';
import { SeasonDiscovery } from './season-discovery.service';
import { hasEligibleRustSource, RepairWorker } from './repair-worker.service';
import { CatalogScanner } from './catalog-scanner.service';
import { ScheduleSync } from './schedule-sync.service';
import { ReconciliationService } from './reconciliation.service';
import {
  ApproveReconciliationDto,
  BackfillAnilistDto,
  BulkJobsDto,
  FixAnimeDto,
  LinkExternalIdDto,
  ListJobsQueryDto,
  ListReconciliationsQueryDto,
  RejectReconciliationDto,
  ResolveLocalReconciliationDto,
  RepairSweepDto,
  ScanAllDto,
  SyncSchedulesDto,
  ToggleSourceDto,
} from './dto/watchtower-reconcile.dto';

@ApiTags('Watchtower')
@ApiBearerAuth()
@Controller('admin/watchtower')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN')
export class WatchtowerController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly release: ReleaseMonitor,
    private readonly season: SeasonDiscovery,
    private readonly repair: RepairWorker,
    private readonly catalog: CatalogScanner,
    private readonly schedule: ScheduleSync,
    @Optional() private readonly reconciliation?: ReconciliationService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Status da fila e saúde das fontes' })
  async status() {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60_000);
    const [
      jobStats,
      sources,
      retryableJobs,
      groupedByTypeStatus,
      doneLast15Min,
      runningJobs,
    ] = await Promise.all([
      this.jobs.stats(),
      this.prisma.watchtowerSourceHealth.findMany(),
      this.prisma.watchtowerJob.findMany({
        where: { status: { in: ['DEAD', 'FAILED'] } },
        select: { id: true, type: true, status: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      typeof this.prisma.watchtowerJob.groupBy === 'function'
        ? this.prisma.watchtowerJob.groupBy({
            by: ['type', 'status'],
            _count: true,
          })
        : Promise.resolve([]),
      typeof this.prisma.watchtowerJob.count === 'function'
        ? this.prisma.watchtowerJob.count({
            where: {
              status: 'DONE',
              updatedAt: { gte: fifteenMinutesAgo },
            },
          })
        : Promise.resolve(0),
      this.prisma.watchtowerJob.findMany({
        where: { status: 'RUNNING' },
        select: {
          id: true,
          type: true,
          dedupeKey: true,
          priority: true,
          attempts: true,
          maxAttempts: true,
          lockedBy: true,
          lockedAt: true,
          payload: true,
        },
        orderBy: { lockedAt: 'asc' },
        take: 50,
      }),
    ]);

    const byTypeStatus: Record<string, Record<string, number>> = {};
    for (const row of groupedByTypeStatus) {
      const typeBucket = (byTypeStatus[row.type] ??= {});
      typeBucket[row.status] = typeof row._count === 'number' ? row._count : 0;
    }

    return {
      jobs: jobStats,
      byTypeStatus,
      doneLast15Min,
      donePerMinLast15Min: Number((doneLast15Min / 15).toFixed(2)),
      runningJobs,
      sources,
      retryableJobs,
    };
  }

  @Get('jobs')
  @ApiOperation({ summary: 'Lista jobs da fila com filtros e paginação' })
  async listJobs(@Query() query: ListJobsQueryDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const where: Prisma.WatchtowerJobWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.search) {
      where.OR = [
        { dedupeKey: { contains: query.search, mode: 'insensitive' } },
        {
          payload: {
            path: ['slug'],
            string_contains: query.search,
          },
        },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.watchtowerJob.findMany({
        where,
        select: {
          id: true,
          type: true,
          dedupeKey: true,
          status: true,
          priority: true,
          attempts: true,
          maxAttempts: true,
          nextRunAt: true,
          lastError: true,
          payload: true,
          updatedAt: true,
        },
        orderBy: [{ updatedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.watchtowerJob.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  @Post('jobs/bulk')
  @ApiOperation({ summary: 'Ações em lote na fila de jobs' })
  async bulkJobs(@Body() body: BulkJobsDto) {
    if (body.action === 'purge-dead') {
      const r = await this.prisma.watchtowerJob.deleteMany({
        where: { status: 'DEAD' },
      });
      return { action: body.action, count: r.count };
    }

    if (body.action === 'cancel-pending-by-type') {
      if (!body.type) {
        throw new BadRequestException(
          'type é obrigatório para cancel-pending-by-type.',
        );
      }
      const r = await this.prisma.watchtowerJob.deleteMany({
        where: { status: 'PENDING', type: body.type },
      });
      return { action: body.action, type: body.type, count: r.count };
    }

    if (body.action === 'retry-dead-by-slug') {
      if (!body.slug) {
        throw new BadRequestException(
          'slug é obrigatório para retry-dead-by-slug.',
        );
      }
      const r = await this.prisma.watchtowerJob.updateMany({
        where: {
          status: { in: ['DEAD', 'FAILED'] },
          OR: [
            { dedupeKey: { contains: body.slug, mode: 'insensitive' } },
            {
              payload: {
                path: ['slug'],
                string_contains: body.slug,
              },
            },
          ],
        },
        data: {
          status: 'PENDING',
          priority: PRIORITY.MANUAL_URGENT,
          attempts: 0,
          nextRunAt: new Date(),
          lastError: null,
          lockedBy: null,
          lockedAt: null,
        },
      });
      return { action: body.action, slug: body.slug, count: r.count };
    }

    throw new BadRequestException('Ação em lote inválida.');
  }

  @Post('jobs/:id/prioritize')
  @ApiOperation({ summary: 'Prioriza job com urgência manual' })
  async prioritizeJob(@Param('id') id: string) {
    const r = await this.prisma.watchtowerJob
      .updateMany({
        where: { id, status: { not: 'RUNNING' } },
        data: {
          priority: PRIORITY.MANUAL_URGENT,
          nextRunAt: new Date(),
          status: 'PENDING',
          attempts: 0,
          lastError: null,
          lockedBy: null,
          lockedAt: null,
        },
      })
      .catch(() => ({ count: 0 }));
    return { ok: r.count === 1 };
  }

  @Delete('jobs/:id')
  @ApiOperation({ summary: 'Remove/cancela job da fila' })
  async deleteJob(@Param('id') id: string) {
    const r = await this.prisma.watchtowerJob
      .deleteMany({ where: { id } })
      .catch(() => ({ count: 0 }));
    return { ok: r.count === 1 };
  }

  @Post('animes/:slug/fix')
  @ApiOperation({
    summary: 'Enfileira SCAN_CATALOG e/ou REPAIR_EPISODE urgente para um anime',
  })
  async fixAnime(@Param('slug') slug: string, @Body() body?: FixAnimeDto) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      select: { id: true, slug: true },
    });
    if (!anime) throw new NotFoundException('Anime não encontrado.');

    const mode = body?.mode ?? 'both';
    let scanQueued = false;
    let repairEnqueued = 0;

    if ((mode === 'scan' || mode === 'both') && body?.episodeNumber == null) {
      await this.jobs.enqueue({
        type: JOB_TYPE.SCAN_CATALOG,
        dedupeKey: `scan-catalog:${anime.id}`,
        payload: { animeId: anime.id, slug: anime.slug },
        priority: PRIORITY.MANUAL_URGENT,
        force: true,
        bypassBackpressure: true,
      });
      scanQueued = true;
    }

    if (mode === 'repair' || mode === 'both') {
      const episodeWhere: Prisma.EpisodeWhereInput =
        body?.episodeNumber != null
          ? {
              animeId: anime.id,
              number: body.episodeNumber,
              ...(body.season != null ? { season: body.season } : {}),
            }
          : {
              animeId: anime.id,
              OR: [{ videoBroken: true }, { videoUrl: null }],
            };

      const episodes = await this.prisma.episode.findMany({
        where: episodeWhere,
        select: {
          season: true,
          number: true,
          sources: { select: { pageUrl: true, verifiedAt: true } },
        },
        orderBy: [{ season: 'asc' }, { number: 'asc' }],
      });

      const repairInputs = episodes.map((ep) => ({
        type: JOB_TYPE.REPAIR_EPISODE,
        dedupeKey: `repair:${anime.id}:${ep.season ?? 1}:${ep.number}`,
        payload: {
          animeId: anime.id,
          slug: anime.slug,
          episodeNumber: ep.number,
          season: ep.season ?? 1,
          rustEligible: hasEligibleRustSource(
            ep.sources,
            anime.slug,
            ep.number,
            ep.season ?? 1,
          ),
        },
        priority: PRIORITY.MANUAL_URGENT,
        force: true,
        bypassBackpressure: true,
      }));

      if (repairInputs.length === 0 && body?.episodeNumber != null) {
        const season = body.season ?? 1;
        await this.jobs.enqueue({
          type: JOB_TYPE.REPAIR_EPISODE,
          dedupeKey: `repair:${anime.id}:${season}:${body.episodeNumber}`,
          payload: {
            animeId: anime.id,
            slug: anime.slug,
            episodeNumber: body.episodeNumber,
            season,
            rustEligible: false,
          },
          priority: PRIORITY.MANUAL_URGENT,
          force: true,
          bypassBackpressure: true,
        });
        repairEnqueued = 1;
      } else if (repairInputs.length > 0) {
        await this.jobs.enqueueMany(repairInputs);
        repairEnqueued = repairInputs.length;
      }
    }

    return {
      anime: anime.slug,
      scanQueued,
      repairEnqueued,
    };
  }

  @Post('check/:slug')
  @ApiOperation({ summary: 'Força verificação de lançamentos de um anime' })
  async check(@Param('slug') slug: string) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      select: { id: true, title: true },
    });
    if (!anime) throw new NotFoundException('Anime não encontrado.');
    const enqueued = await this.release.checkOne(anime.id);
    return { anime: anime.title?.trim() || slug, enqueued };
  }

  @Post('jobs/:id/retry')
  @ApiOperation({ summary: 'Reenfileira job DEAD/FAILED' })
  async retry(@Param('id') id: string) {
    const r = await this.prisma.watchtowerJob
      .updateMany({
        where: { id, status: { in: ['DEAD', 'FAILED'] } },
        data: {
          status: 'PENDING',
          attempts: 0,
          nextRunAt: new Date(),
          lastError: null,
          lockedBy: null,
          lockedAt: null,
        },
      })
      .catch(() => ({ count: 0 }));
    return { ok: r.count === 1 };
  }

  @Post('sources/:id/toggle')
  @ApiOperation({ summary: 'Liga/desliga fonte' })
  async toggle(@Param('id') id: string, @Body() body: ToggleSourceDto) {
    await this.prisma.watchtowerSourceHealth.upsert({
      where: { sourceId: id },
      update: {
        disabled: body.disabled,
        disabledByAdmin: body.disabled,
        consecutiveFailures: 0,
      },
      create: {
        sourceId: id,
        disabled: body.disabled,
        disabledByAdmin: body.disabled,
      },
    });
    return { sourceId: id, disabled: body.disabled };
  }

  @Post('discover')
  @ApiOperation({ summary: 'Força descoberta de temporada' })
  async discover(@Query('queue') queue?: string) {
    // O painel não precisa manter a conexão aberta durante a paginação do AniList.
    if (queue === 'true' && process.env.WATCHTOWER_ENABLED === 'true') {
      await this.jobs.enqueue({
        type: JOB_TYPE.DISCOVER_SEASON,
        dedupeKey: 'discover-season',
        payload: {},
        priority: PRIORITY.DISCOVER_SEASON,
      });
      return { queued: true };
    }
    const created = await this.season.discover();
    return { created };
  }

  @Post('repair')
  @ApiOperation({ summary: 'Enfileira varredura de reparo (assíncrono)' })
  async repairSweep(@Body() body?: RepairSweepDto) {
    await this.jobs.enqueue({
      type: JOB_TYPE.REPAIR_SWEEP,
      dedupeKey: body?.slug ? `repair-sweep:${body.slug}` : 'repair-sweep',
      payload: body?.slug ? { slug: body.slug } : {},
      priority: PRIORITY.MANUAL_URGENT,
      force: true,
      bypassBackpressure: true,
    });
    return { queued: true, slug: body?.slug ?? null };
  }

  @Post('scan-all')
  @ApiOperation({
    summary: 'Enfileira escaneamento de catálogo de todos animes (assíncrono)',
  })
  async scanAll(@Body() body?: ScanAllDto) {
    const force = body?.force ?? false;
    await this.jobs.enqueue({
      type: JOB_TYPE.SCAN_CATALOG,
      dedupeKey: 'scan-all',
      payload: { force },
      priority: PRIORITY.MANUAL_URGENT,
      force: true,
      bypassBackpressure: true,
    });
    return { queued: true, force };
  }

  @Post('backfill-anilist')
  @ApiOperation({
    summary: 'Enfileira backfill de anilistId/metadados (assíncrono)',
  })
  async backfillAnilist(@Body() body?: BackfillAnilistDto) {
    await this.jobs.enqueue({
      type: JOB_TYPE.BACKFILL_ANILIST,
      dedupeKey: 'backfill-anilist',
      payload: body?.dryRun !== undefined ? { dryRun: body.dryRun } : {},
      priority: PRIORITY.MANUAL_URGENT,
      force: true,
      bypassBackpressure: true,
    });
    return { queued: true };
  }

  @Post('sync-schedules')
  @ApiOperation({
    summary: 'Enfileira sync de horários fixos (assíncrono)',
  })
  async syncSchedules(@Body() body?: SyncSchedulesDto) {
    await this.jobs.enqueue({
      type: JOB_TYPE.SYNC_SCHEDULES,
      dedupeKey: 'sync-schedules',
      payload: body?.afterId ? { afterId: body.afterId } : {},
      priority: PRIORITY.MANUAL_URGENT,
      force: true,
      bypassBackpressure: true,
    });
    return { queued: true };
  }

  @Get('reconciliations')
  @ApiOperation({ summary: 'Lista fila de revisão de reconciliação' })
  listReconciliations(@Query() query: ListReconciliationsQueryDto = {}) {
    return this.reconciliation!.listReviews({
      status: query.status,
      provider: query.provider,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });
  }

  @Get('reconciliations/:id')
  @ApiOperation({ summary: 'Detalha item da fila de revisão de reconciliação' })
  getReconciliation(@Param('id') id: string) {
    return this.reconciliation!.getReview(id);
  }

  @Post('reconciliations/:id/approve')
  @Audit('APPROVE', 'ReconciliationReview')
  @ApiOperation({
    summary: 'Aprova vínculo externo da fila de revisão (transacional)',
  })
  approveReconciliation(
    @Param('id') id: string,
    @Body() body: ApproveReconciliationDto,
    @Req() req?: AuthenticatedRequest,
  ) {
    return this.reconciliation!.approveReview(
      id,
      {
        externalId: body.externalId,
        relation: body.relation,
        season: body.season,
        malId: body.malId,
        englishTitle: body.englishTitle,
      },
      req?.user?.id,
    );
  }

  @Post('reconciliations/:id/reject')
  @Audit('REJECT', 'ReconciliationReview')
  @ApiOperation({
    summary: 'Rejeita sugestão da fila de revisão sem alterar o Anime',
  })
  rejectReconciliation(
    @Param('id') id: string,
    @Body() body?: RejectReconciliationDto,
    @Req() req?: AuthenticatedRequest,
  ) {
    return this.reconciliation!.rejectReview(id, body?.reason, req?.user?.id);
  }

  @Post('reconciliations/:id/resolve-local')
  @Audit('APPROVE', 'ReconciliationReview')
  @ApiOperation({
    summary:
      'Resolve revisão local de temporada selecionando um candidato Anime existente',
  })
  resolveLocalReconciliation(
    @Param('id') id: string,
    @Body() body: ResolveLocalReconciliationDto,
    @Req() req?: AuthenticatedRequest,
  ) {
    return this.reconciliation!.resolveLocalCandidate(
      id,
      body.candidateAnimeId,
      req?.user?.id,
    );
  }

  @Post('animes/:animeId/external-ids')
  @Audit('LINK', 'AnimeExternalId')
  @ApiOperation({
    summary: 'Vincula identidade externa (EXACT ou PART_OF com temporada)',
  })
  linkExternalId(
    @Param('animeId') animeId: string,
    @Body() body: LinkExternalIdDto,
  ) {
    return this.reconciliation!.linkExternalIdentity({
      animeId,
      provider: body.provider,
      externalId: body.externalId,
      relation: body.relation,
      season: body.season,
    });
  }
}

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
  Body,
  Controller,
  Get,
  NotFoundException,
  Optional,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { PrismaService } from '@/prisma/prisma.service';
import { extractJobKey, JOB_TYPE, PRIORITY } from './watchtower.types';
import { JobsService } from './jobs.service';
import { ReleaseMonitor } from './release-monitor.service';
import { SeasonDiscovery } from './season-discovery.service';
import { RepairWorker } from './repair-worker.service';
import { CatalogScanner } from './catalog-scanner.service';
import { ScheduleSync } from './schedule-sync.service';
import { ReconciliationService } from './reconciliation.service';
import {
  ApproveReconciliationDto,
  BackfillAnilistDto,
  LinkExternalIdDto,
  ListReconciliationsQueryDto,
  PauseQueueDto,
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
    const [jobStats, sources, retryableJobs, paused] = await Promise.all([
      this.jobs.stats(),
      this.prisma.watchtowerSourceHealth.findMany(),
      this.prisma.watchtowerJob.findMany({
        where: { status: { in: ['DEAD', 'FAILED'] } },
        select: { id: true, type: true, status: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      this.jobs.isPaused(),
    ]);
    return { jobs: jobStats, sources, retryableJobs, paused };
  }

  @Post('pause')
  @Audit('PAUSE', 'WatchtowerQueue')
  @ApiOperation({ summary: 'Pausa ou retoma o backfill da fila Watchtower' })
  async pause(@Body() body: PauseQueueDto) {
    const paused = await this.jobs.setPaused(body.paused);
    return { paused };
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Consulta status de um job da fila Watchtower' })
  async jobStatus(@Param('id') id: string) {
    const job = await this.prisma.watchtowerJob.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        status: true,
        lastError: true,
        updatedAt: true,
      },
    });
    if (!job) throw new NotFoundException('Job não encontrado.');
    return job;
  }

  @Post('episodes/:slug/:number/reextract')
  @Audit('REEXTRACT', 'Episode')
  @ApiOperation({
    summary: 'Enfileira re-extração manual urgente de um episódio',
  })
  async reextractEpisode(
    @Param('slug') slug: string,
    @Param('number', ParseIntPipe) number: number,
    @Query('season', new ParseIntPipe({ optional: true }))
    season: number | undefined,
  ) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      select: { id: true, slug: true, title: true },
    });
    if (!anime) throw new NotFoundException('Anime não encontrado.');
    const targetSeason = season ?? 1;
    const dedupeKey = extractJobKey(anime.id, targetSeason, number);
    await this.jobs.enqueue({
      type: JOB_TYPE.EXTRACT_EPISODE,
      dedupeKey,
      priority: PRIORITY.MANUAL_URGENT,
      force: true,
      payload: {
        animeId: anime.id,
        slug: anime.slug,
        episodeNumber: number,
        season: targetSeason,
      },
    });
    const job = await this.prisma.watchtowerJob.findUnique({
      where: {
        type_dedupeKey: { type: JOB_TYPE.EXTRACT_EPISODE, dedupeKey },
      },
      select: { id: true, status: true },
    });
    return {
      jobId: job?.id ?? null,
      dedupeKey,
      status: job?.status ?? 'PENDING',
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
  @ApiOperation({ summary: 'Força varredura de reparo' })
  async repairSweep(@Body() body?: RepairSweepDto) {
    const enqueued = await this.repair.sweep(body?.slug);
    return { enqueued, slug: body?.slug ?? null };
  }

  @Post('scan-all')
  @ApiOperation({ summary: 'Força escaneamento de catálogo de todos animes' })
  async scanAll(@Body() body?: ScanAllDto) {
    const res = await this.catalog.scanAll(body?.force ?? false);
    return res;
  }

  @Post('backfill-anilist')
  @ApiOperation({ summary: 'Força backfill de anilistId/metadados (batch)' })
  async backfillAnilist(@Body() body?: BackfillAnilistDto) {
    const matched =
      body?.dryRun !== undefined
        ? await this.schedule.backfillAnilist({ dryRun: body.dryRun })
        : await this.schedule.backfillAnilist();
    return { matched };
  }

  @Post('sync-schedules')
  @ApiOperation({ summary: 'Força sync de horários fixos (AnimeSchedule)' })
  async syncSchedules(@Body() body?: SyncSchedulesDto) {
    const synced = await this.schedule.syncSchedules(body);
    return { synced };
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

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
  Optional,
  Param,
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
  RejectReconciliationDto,
  RepairSweepDto,
  ScanAllDto,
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
    const [jobStats, sources] = await Promise.all([
      this.jobs.stats(),
      this.prisma.watchtowerSourceHealth.findMany(),
    ]);
    return { jobs: jobStats, sources };
  }

  @Post('check/:slug')
  @ApiOperation({ summary: 'Força verificação de lançamentos de um anime' })
  async check(@Param('slug') slug: string) {
    const anime = await this.prisma.anime.findUnique({
      where: { slug },
      select: { id: true, title: true },
    });
    if (!anime) return { error: 'Anime não encontrado' };
    const enqueued = await this.release.checkOne(anime.id);
    return { anime: anime.title, enqueued };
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
  async discover() {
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
  async syncSchedules() {
    const synced = await this.schedule.syncSchedules();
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

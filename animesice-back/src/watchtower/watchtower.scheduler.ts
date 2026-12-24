/**
 * WatchtowerScheduler — dispatcher de cron do NestJS.
 *
 *Ticks:
 *  - a cada 1 min: processa até min(WT_TICK_BATCH, MAX_CONCURRENT_SCRAPES)
 *    scrapes e scans de catálogo, mais um controle, p/ descobertas não esperarem
 *    atrás de extrações antigas; scrapes têm timeout rígido (WT_JOB_TIMEOUT_MS)
 *  - a cada 15 min: enfileira CHECK_RELEASES + reapStale
 *  - a cada 15 min: avança a reparação incremental de capas vazias
 *  - a cada 6h: enfileira GAP_CHECK (detecta gaps de episódios e enfileira SCAN_CATALOG)
 *  - 1x/dia (03:00): DISCOVER_SEASON + repair sweep + canário revive + scanAll (gaps only)
 *
 * Guarda se WATCHTOWER_ENABLED != 'true' — feature flag total.
 * Sub-flags: WT_SEASON_DISCOVERY_ENABLED, WT_REPAIR_ENABLED.
 *
 * NOTA: scanAll roda SEM force — o force=true varre o catálogo INTEIRO e
 * afoga a fila com milhares de EXTRACT_EPISODE (backfill), faminto o
 * CHECK_RELEASES (episódios novos).
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@/prisma/prisma.service';
import { JobsService, WatchtowerJobRow } from './jobs.service';
import { WorkerService } from './worker.service';
import { RepairWorker } from './repair-worker.service';
import { HealthMonitor } from './health-monitor.service';
import { CatalogScanner } from './catalog-scanner.service';
import { AnimeCoverRepair } from './anime-cover-repair.service';
import { CONTROL_JOB_TYPES, JOB_TYPE, PRIORITY } from './watchtower.types';
import { MangaSyncService } from '@/manga/manga-sync.service';

const TICK_BATCH = Number(process.env.WT_TICK_BATCH ?? 20);
const STALE_MS = 10 * 60_000;
/** Timeout rígido por job de extração/varredura: um scrape travado (ex:
 * resolução de player via chromium) não pode congelar a fila inteira. O job
 * fica RUNNING e é reapado pelo reapStale com backoff; maxAttempts o converte
 * em DEAD.
 */
const JOB_TIMEOUT_MS = Number(process.env.WT_JOB_TIMEOUT_MS ?? 180_000);
/** Timeout folgado p/ jobs de controle: checkAll varre TODOS os animes em
 * lançamento via AniList e legitmamente leva >3min (observado ~3.5min em prod).
 */
const CONTROL_TIMEOUT_MS = Number(
  process.env.WT_CONTROL_TIMEOUT_MS ?? 15 * 60_000,
);
const DISPATCH_POLL_MS = Number(process.env.WT_DISPATCH_POLL_MS ?? 4_000);
const configuredConcurrency = Number(process.env.MAX_CONCURRENT_SCRAPES ?? 2);
const TICK_CONCURRENCY =
  Number.isInteger(configuredConcurrency) && configuredConcurrency > 0
    ? configuredConcurrency
    : 2;

@Injectable()
export class WatchtowerScheduler implements OnModuleInit, OnModuleDestroy {
  private running = false;
  private stopped = false;
  private dispatchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly activeSlots = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly worker: WorkerService,
    private readonly repair: RepairWorker,
    private readonly health: HealthMonitor,
    private readonly catalog: CatalogScanner,
    private readonly coverRepair: AnimeCoverRepair,
    private readonly mangaSync: MangaSyncService,
  ) {}

  onModuleInit(): void {
    this.stopped = false;
    if (this.enabled()) {
      console.error(
        `[WATCHTOWER] iniciado — tick batch=${TICK_BATCH} concurrency=${TICK_CONCURRENCY} poll=${DISPATCH_POLL_MS}ms`,
      );
      void this.enqueueStartupJobs();
      this.scheduleNextDispatch(DISPATCH_POLL_MS);
    } else {
      console.error(
        '[WATCHTOWER] tarefas de anime desabilitadas (WATCHTOWER_ENABLED!=true)',
      );
    }
    console.error(
      `[MANGA_SYNC] ${this.mangaEnabled() ? 'ativo' : 'desativado'} no boot` +
        (process.env.WT_MANGA_ENABLED === 'false'
          ? ' (WT_MANGA_ENABLED=false)'
          : ''),
    );
    void this.syncManga('boot');
  }

  onModuleDestroy(): void {
    this.stopped = true;
    if (this.dispatchTimer) {
      clearTimeout(this.dispatchTimer);
      this.dispatchTimer = null;
    }
  }

  private scheduleNextDispatch(delayMs: number): void {
    if (this.stopped || process.env.NODE_ENV === 'test') return;
    if (this.dispatchTimer) clearTimeout(this.dispatchTimer);
    this.dispatchTimer = setTimeout(() => {
      void this.tick().finally(() => {
        this.scheduleNextDispatch(DISPATCH_POLL_MS);
      });
    }, delayMs);
    this.dispatchTimer.unref?.();
  }

  private mangaEnabled(): boolean {
    return (
      process.env.WT_MANGA_ENABLED !== 'false' &&
      process.env.NODE_ENV !== 'test' &&
      (process.env.NODE_ENV === 'production' || this.enabled())
    );
  }

  async syncManga(reason: 'boot' | 'tick'): Promise<void> {
    if (!this.mangaEnabled()) return;
    try {
      const status = await this.mangaSync.execute(reason);
      if (reason === 'boot' && status.lastRunAt) {
        console.error(
          '[MANGA_SYNC] execução inicial concluída:',
          status.lastResult,
        );
      }
    } catch (e) {
      console.error(
        '[MANGA_SEED] sincronização falhou; tentará no próximo ciclo:',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async mangaTick(): Promise<void> {
    await this.syncManga('tick');
  }

  private async enqueueStartupJobs(): Promise<void> {
    try {
      if (process.env.WT_REPAIR_ENABLED !== 'false') {
        await this.repair.sweep();
      }
      if (process.env.WT_BACKFILL_ENABLED === 'true') {
        await this.jobs.enqueue({
          type: JOB_TYPE.BACKFILL_ANILIST,
          dedupeKey: 'backfill-anilist',
          payload: {},
          priority: PRIORITY.BACKFILL_ANILIST,
        });
      }
      if (process.env.WT_SCHEDULE_SYNC_ENABLED === 'true') {
        await this.jobs.enqueue({
          type: JOB_TYPE.SYNC_SCHEDULES,
          dedupeKey: 'sync-schedules',
          payload: {},
          priority: PRIORITY.SYNC_SCHEDULES,
        });
      }
    } catch (e) {
      console.error(
        '[WATCHTOWER] startup jobs enqueue falhou:',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  private enabled(): boolean {
    return process.env.WATCHTOWER_ENABLED === 'true';
  }

  /**
   * Dispatcher contínuo com pool de slots independentes (sem Promise.all).
   *
   * Assim que um job rápido termina, seu slot é liberado imediatamente para
   * o próximo poll (3–5s) sem esperar um job lento de 180s. Controles e scans
   * rodam fora do pool de slots de scraping.
   */
  async tick(): Promise<void> {
    if (!this.enabled() || this.running) return;
    const maxSlots = Math.min(TICK_BATCH, TICK_CONCURRENCY);
    const freeSlots = Math.max(0, maxSlots - this.activeSlots.size);
    if (freeSlots === 0) return;
    this.running = true;
    try {
      const paused = await this.jobs.isPaused();
      const rustRepair = process.env.WT_RUST_REPAIR_ENABLED === 'true';
      const batch = paused
        ? await this.jobs.claimBatch(freeSlots, rustRepair, { maxPriority: 20 })
        : await this.jobs.claimBatch(freeSlots, rustRepair);
      for (const job of batch) {
        const isDiscovery =
          CONTROL_JOB_TYPES.has(job.type) || job.type === JOB_TYPE.SCAN_CATALOG;
        if (isDiscovery) {
          void this.processWithTimeout(job);
        } else {
          const slotPromise = this.processWithTimeout(job).finally(() => {
            this.activeSlots.delete(slotPromise);
          });
          this.activeSlots.add(slotPromise);
        }
      }
    } finally {
      this.running = false;
    }
  }

  /**
   * Processa um job com timeout rígido e AbortSignal real. Ao estourar, aborta
   * fetch e fecha BrowserContext travado no BrowserPool, evitando vazamento.
   */
  private async processWithTimeout(job: WatchtowerJobRow): Promise<void> {
    const timeoutMs = CONTROL_JOB_TYPES.has(job.type)
      ? CONTROL_TIMEOUT_MS
      : JOB_TIMEOUT_MS;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const proc = this.worker.process(job, controller.signal).catch((e) => {
        console.error(
          '[WATCHTOWER] job falhou fora do tick:',
          job.type,
          e instanceof Error ? e.message : String(e),
        );
      });
      await Promise.race([
        proc,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const err = new Error(
              `job ${job.type} excedeu ${timeoutMs}ms (abortado)`,
            );
            controller.abort(err);
            reject(err);
          }, timeoutMs);
        }),
      ]);
    } catch (err) {
      console.error(
        '[WATCHTOWER] tick skip (timeout):',
        job.type,
        job.id,
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** Limpeza diária (TTL): remove DONE > 3 dias e DEAD > 14 dias. */
  @Cron('0 4 * * *')
  async cleanupJobs(): Promise<void> {
    if (!this.enabled()) return;
    await this.jobs.cleanupOldJobs().catch((e) => {
      console.error(
        '[WATCHTOWER] cleanup de jobs antigos falhou:',
        e instanceof Error ? e.message : String(e),
      );
    });
  }

  @Cron('0 */15 * * * *')
  async scheduleReleases(): Promise<void> {
    if (!this.enabled()) return;
    await this.jobs.reapStale(
      Math.max(STALE_MS, JOB_TIMEOUT_MS),
      Math.max(STALE_MS, CONTROL_TIMEOUT_MS),
    );
    await this.jobs.enqueue({
      type: JOB_TYPE.CHECK_RELEASES,
      dedupeKey: 'check-releases',
      payload: {},
      priority: PRIORITY.CHECK_RELEASES,
    });
  }

  /**
   * A cada 6h: detecta animes com gaps nos episódios (ex: One Piece 110→1037)
   * e enfileira SCAN_CATALOG force para repará-los.
   */
  @Cron('0 */6 * * *')
  async gapCheck(): Promise<void> {
    if (!this.enabled()) return;
    await this.jobs.enqueue({
      type: JOB_TYPE.GAP_CHECK,
      dedupeKey: 'gap-check',
      payload: {},
      priority: PRIORITY.GAP_CHECK,
    });
    await this.catalog.scanAll(false, true).catch((e) => {
      console.error(
        '[WATCHTOWER] scan de animes em lançamento falhou:',
        e instanceof Error ? e.message : String(e),
      );
    });
  }

  @Cron('0 */15 * * * *')
  async repairMissingCovers(): Promise<void> {
    if (!this.enabled()) return;
    await this.coverRepair.sweep().catch((e) => {
      console.error(
        '[WATCHTOWER] cover repair falhou:',
        e instanceof Error ? e.message : String(e),
      );
    });
  }

  @Cron('0 3 * * *')
  async dailyTasks(): Promise<void> {
    if (!this.enabled()) return;
    await this.health.reviveOne().catch(() => undefined);
    if (process.env.WT_REPAIR_ENABLED !== 'false') {
      await this.repair.sweep().catch((e) => {
        console.error(
          '[WATCHTOWER] repair sweep falhou:',
          e instanceof Error ? e.message : String(e),
        );
      });
      await this.repair.backfillSources().catch((e) => {
        console.error(
          '[WATCHTOWER] source backfill falhou:',
          e instanceof Error ? e.message : String(e),
        );
      });
    }
    if (process.env.WT_SEASON_DISCOVERY_ENABLED !== 'false') {
      await this.jobs.enqueue({
        type: JOB_TYPE.DISCOVER_SEASON,
        dedupeKey: 'discover-season',
        payload: {},
        priority: PRIORITY.DISCOVER_SEASON,
      });
      await this.catalog.scanAll(false).catch((e) => {
        console.error(
          '[WATCHTOWER] scanAll falhou:',
          e instanceof Error ? e.message : String(e),
        );
      });
    }
    // Backfill de metadados (anilistId/season/year) + horários fixos (AnimeSchedule).
    // O backfill auto-enfileira continua até zerar; o sync de horários é
    // idempotente e atualiza o calendário semanal.
    // OPT-IN: só rodam com WT_BACKFILL_ENABLED=true / WT_SCHEDULE_SYNC_ENABLED=true.
    // O matcher de título é heurístico — nunca rodar sobre o catálogo inteiro
    // sem supervisão (falsa positivos poluem anilistId/year/season/studios).
    if (process.env.WT_BACKFILL_ENABLED === 'true') {
      await this.jobs.enqueue({
        type: JOB_TYPE.BACKFILL_ANILIST,
        dedupeKey: 'backfill-anilist',
        payload: {},
        priority: PRIORITY.BACKFILL_ANILIST,
      });
    }
    if (process.env.WT_SCHEDULE_SYNC_ENABLED === 'true') {
      await this.jobs.enqueue({
        type: JOB_TYPE.SYNC_SCHEDULES,
        dedupeKey: 'sync-schedules',
        payload: {},
        priority: PRIORITY.SYNC_SCHEDULES,
      });
    }
  }
}

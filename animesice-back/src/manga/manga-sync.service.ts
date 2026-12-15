import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaAutoIngestService } from './auto-ingest/auto-ingest.service';
import { MangaSeedService } from './manga-seed.service';

const ENABLED_KEY = 'manga.sync.enabled';
const INTERVAL_KEY = 'manga.sync.intervalMinutes';
const LAST_RUN_KEY = 'manga.sync.lastRunAt';
const LAST_RESULT_KEY = 'manga.sync.lastResult';
const MAX_FAILURE_DETAILS = 10;
const MAX_FAILURE_DETAIL_LENGTH = 240;

export interface MangaSyncStatus {
  enabled: boolean;
  intervalMinutes: number;
  blockedByEnv: boolean;
  running: boolean;
  lastRunAt: string | null;
  lastResult: {
    imported: number;
    skipped: number;
    failures: number;
    failureDetails?: string[];
    failuresTruncated?: boolean;
    mangalivre?: {
      discovered: number;
      attempted?: number;
      pagesFetched?: number;
      imported: number;
    };
  } | null;
}

function environmentBlocksSync(): boolean {
  return process.env.WT_MANGA_ENABLED === 'false';
}

function boundedFailureDetails(details: string[]): string[] {
  return details.slice(0, MAX_FAILURE_DETAILS).map((detail) => {
    const safe = detail
      .replace(/https?:\/\/\S+/g, '[url]')
      .replace(/[\r\n\t]/g, ' ');
    return safe.length > MAX_FAILURE_DETAIL_LENGTH
      ? `${safe.slice(0, MAX_FAILURE_DETAIL_LENGTH - 1)}…`
      : safe;
  });
}

@Injectable()
export class MangaSyncService {
  private running = false;
  private readonly logger = new Logger(MangaSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly seed: MangaSeedService,
    private readonly autoIngest: MangaAutoIngestService,
  ) {}

  async status(): Promise<MangaSyncStatus> {
    const rows = await this.prisma.siteSetting.findMany({
      where: {
        key: { in: [ENABLED_KEY, INTERVAL_KEY, LAST_RUN_KEY, LAST_RESULT_KEY] },
      },
      select: { key: true, value: true },
    });
    const values = new Map(rows.map(({ key, value }) => [key, value]));
    const parsedInterval = Number(values.get(INTERVAL_KEY));
    let lastResult: MangaSyncStatus['lastResult'] = null;
    try {
      const parsed: unknown = JSON.parse(values.get(LAST_RESULT_KEY) ?? 'null');
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        Number.isInteger((parsed as Record<string, unknown>).imported) &&
        Number.isInteger((parsed as Record<string, unknown>).skipped) &&
        Number.isInteger((parsed as Record<string, unknown>).failures)
      ) {
        lastResult = {
          imported: (parsed as { imported: number }).imported,
          skipped: (parsed as { skipped: number }).skipped,
          failures: (parsed as { failures: number }).failures,
        };
        const failureDetails = (parsed as Record<string, unknown>)
          .failureDetails;
        if (Array.isArray(failureDetails)) {
          lastResult.failureDetails = boundedFailureDetails(
            failureDetails.filter(
              (detail): detail is string => typeof detail === 'string',
            ),
          );
        }
        const failuresTruncated = (parsed as Record<string, unknown>)
          .failuresTruncated;
        if (typeof failuresTruncated === 'boolean') {
          lastResult.failuresTruncated = failuresTruncated;
        }
        const mangalivre = (parsed as Record<string, unknown>).mangalivre;
        if (typeof mangalivre === 'object' && mangalivre !== null) {
          const discovered = (mangalivre as Record<string, unknown>).discovered;
          const imported = (mangalivre as Record<string, unknown>).imported;
          const attempted = (mangalivre as Record<string, unknown>).attempted;
          if (
            Number.isInteger(discovered) &&
            Number.isInteger(imported) &&
            (discovered as number) >= 0 &&
            (imported as number) >= 0
          ) {
            const pagesFetched = (mangalivre as Record<string, unknown>)
              .pagesFetched;
            lastResult.mangalivre = {
              discovered: discovered as number,
              imported: imported as number,
              ...(Number.isInteger(attempted) && (attempted as number) >= 0
                ? { attempted: attempted as number }
                : {}),
              ...(Number.isInteger(pagesFetched) &&
              (pagesFetched as number) >= 0
                ? { pagesFetched: pagesFetched as number }
                : {}),
            };
          }
        }
      }
    } catch {
      lastResult = null;
    }
    return {
      enabled:
        values.get(ENABLED_KEY) === null ||
        values.get(ENABLED_KEY) === undefined
          ? true
          : values.get(ENABLED_KEY) === 'true',
      intervalMinutes:
        Number.isInteger(parsedInterval) &&
        parsedInterval >= 15 &&
        parsedInterval <= 1440
          ? parsedInterval
          : 60,
      blockedByEnv: environmentBlocksSync(),
      running: this.running,
      lastRunAt: values.get(LAST_RUN_KEY) ?? null,
      lastResult,
    };
  }

  async updateSettings(settings: {
    enabled: boolean;
    intervalMinutes: number;
  }): Promise<MangaSyncStatus> {
    await this.prisma.$transaction([
      this.prisma.siteSetting.upsert({
        where: { key: ENABLED_KEY },
        update: { value: String(settings.enabled) },
        create: { key: ENABLED_KEY, value: String(settings.enabled) },
      }),
      this.prisma.siteSetting.upsert({
        where: { key: INTERVAL_KEY },
        update: { value: String(settings.intervalMinutes) },
        create: { key: INTERVAL_KEY, value: String(settings.intervalMinutes) },
      }),
    ]);
    return this.status();
  }

  async execute(trigger: 'boot' | 'tick' | 'manual'): Promise<MangaSyncStatus> {
    if (this.running) {
      if (trigger === 'manual')
        throw new ConflictException('Sincronização já está em execução');
      return { ...(await this.status()), running: false };
    }
    this.running = true;
    try {
      const state = await this.status();
      if (state.blockedByEnv) {
        if (trigger === 'manual')
          throw new ConflictException('Sincronização bloqueada pelo ambiente');
        return { ...state, running: false };
      }
      if (trigger !== 'manual' && !state.enabled)
        return { ...state, running: false };
      if (trigger !== 'manual' && state.lastRunAt) {
        const last = Date.parse(state.lastRunAt);
        if (
          Number.isFinite(last) &&
          Date.now() - last < state.intervalMinutes * 60_000
        ) {
          return { ...state, running: false };
        }
      }

      let result: MangaSyncStatus['lastResult'];
      try {
        const summary = await this.seed.run();
        // Cycle 3: depois do catálogo embutido, a auto-ingestão descobre e
        // adiciona sozinha os capítulos ausentes das fontes configuradas —
        // falha dela não invalida o resultado do seed.
        let autoFailures: string[] = [];
        let autoFailureCount = 0;
        let autoFailuresTruncated = false;
        let autoImported = 0;
        let autoSkipped = 0;
        let autoMangalivre:
          | {
              discovered: number;
              attempted?: number;
              pagesFetched?: number;
              imported: number;
            }
          | undefined;
        try {
          const auto = await this.autoIngest.run();
          autoImported = auto.imported;
          autoSkipped = auto.skipped;
          autoFailures = auto.failures;
          autoFailureCount = auto.failureCount ?? auto.failures.length;
          autoFailuresTruncated = auto.failuresTruncated ?? false;
          if (
            auto.mangalivreDiscovered !== undefined ||
            auto.mangalivreImported !== undefined
          ) {
            autoMangalivre = {
              discovered: auto.mangalivreDiscovered ?? 0,
              ...(auto.mangalivreAttempted !== undefined
                ? { attempted: auto.mangalivreAttempted }
                : {}),
              ...(auto.mangalivrePagesFetched !== undefined
                ? { pagesFetched: auto.mangalivrePagesFetched }
                : {}),
              imported: auto.mangalivreImported ?? 0,
            };
          }
        } catch (error) {
          autoFailures = [
            `auto-ingest: ${error instanceof Error ? error.message : String(error)}`,
          ];
          autoFailureCount = 1;
        }
        const failureDetails = boundedFailureDetails([
          ...summary.failures.map((detail) => `seed: ${detail}`),
          ...autoFailures,
        ]);
        const failureCount = summary.failures.length + autoFailureCount;
        result = {
          imported: summary.imported + autoImported,
          skipped: summary.skipped + autoSkipped,
          failures: failureCount,
          ...(failureDetails.length > 0 ? { failureDetails } : {}),
          ...(failureCount > failureDetails.length || autoFailuresTruncated
            ? { failuresTruncated: true }
            : failureDetails.length > 0
              ? { failuresTruncated: false }
              : {}),
          ...(autoMangalivre ? { mangalivre: autoMangalivre } : {}),
        };
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        const failureDetails = boundedFailureDetails([`seed: ${detail}`]);
        result = {
          imported: 0,
          skipped: 0,
          failures: 1,
          failureDetails,
          ...(failureDetails.length < 1 ? { failuresTruncated: true } : {}),
        };
      }
      this.logger.log(
        JSON.stringify({ event: 'manga-sync.completed', trigger, ...result }),
      );
      const lastRunAt = new Date().toISOString();
      await this.prisma.$transaction([
        this.prisma.siteSetting.upsert({
          where: { key: LAST_RUN_KEY },
          update: { value: lastRunAt },
          create: { key: LAST_RUN_KEY, value: lastRunAt },
        }),
        this.prisma.siteSetting.upsert({
          where: { key: LAST_RESULT_KEY },
          update: { value: JSON.stringify(result) },
          create: { key: LAST_RESULT_KEY, value: JSON.stringify(result) },
        }),
      ]);
    } finally {
      this.running = false;
    }
    return this.status();
  }
}

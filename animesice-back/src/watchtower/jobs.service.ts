/**
 * JobsService — fila de jobs no Postgres com claim atômico e backoff.
 *
 * Claim: UPDATE ... SET status=RUNNING, lockedBy, lockedAt WHERE id = ? AND
 * status = PENDING RETURNING *. Evita race entre múltiplas instâncias (embora
 * seja singleton, protege contra restarts/overlap de cron).
 *
 * Backoff exponencial em nextRunAt; DEAD após maxAttempts.
 */
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { HealthMonitor } from './health-monitor.service';
import {
  CONTROL_JOB_TYPES,
  JOB_TYPE,
  nextBackoffMs,
  priorityForSlug,
  sourceIdFromEpisodeUrl,
} from './watchtower.types';

const DEFAULT_EXTRACT_MAX_PENDING = 1000;
const DEFAULT_SCAN_MAX_PENDING = 200;
const DEAD_RESURRECT_MS = 30 * 24 * 60 * 60_000;
const SCAN_COOLDOWN_AIRING_MS = 6 * 60 * 60_000;
const SCAN_COOLDOWN_FINISHED_MS = 7 * 24 * 60 * 60_000;
const DONE_TTL_MS = 3 * 24 * 60 * 60_000;
const DEAD_TTL_MS = 14 * 24 * 60 * 60_000;
const ANIME_BREAKER_FAILURE_THRESHOLD = 3;
const ANIME_BREAKER_WINDOW_MS = 7 * 24 * 60 * 60_000;
const ANIME_BREAKER_ERROR_FRAGMENT = 'Nenhuma fonte resolveu';
export const WATCHTOWER_PAUSED_SETTING_KEY = 'watchtowerPaused';

function envPositiveInt(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isSafeInteger(raw) && raw > 0 ? raw : fallback;
}

function defaultMaxAttempts(type: string, priority: number): number {
  if (type === JOB_TYPE.EXTRACT_EPISODE && priority >= 80) return 3;
  return 5;
}

function scanCooldownMs(payload: unknown): number {
  const status = (payload as { status?: string } | null)?.status;
  return status === 'LANCAMENTO'
    ? SCAN_COOLDOWN_AIRING_MS
    : SCAN_COOLDOWN_FINISHED_MS;
}

export interface EnqueueInput {
  type: string;
  dedupeKey: string;
  payload: unknown;
  priority?: number;
  maxAttempts?: number;
  force?: boolean;
  bypassBackpressure?: boolean;
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly health?: HealthMonitor,
  ) {}

  async isPaused(): Promise<boolean> {
    if (!this.prisma.siteSetting?.findUnique) return false;
    const row = await this.prisma.siteSetting.findUnique({
      where: { key: WATCHTOWER_PAUSED_SETTING_KEY },
      select: { value: true },
    });
    return row?.value === 'true';
  }

  async setPaused(paused: boolean): Promise<boolean> {
    await this.prisma.siteSetting.upsert({
      where: { key: WATCHTOWER_PAUSED_SETTING_KEY },
      update: { value: String(paused) },
      create: { key: WATCHTOWER_PAUSED_SETTING_KEY, value: String(paused) },
    });
    return paused;
  }

  /**
   * Circuit breaker por anime no backfill: se o anime acumulou >= 3 falhas
   * consecutivas de EXTRACT_EPISODE com "Nenhuma fonte resolveu" nos últimos
   * 7 dias, pausa novos enqueues automáticos (force: true continua passando).
   */
  private async isAnimeCircuitOpen(animeId: string): Promise<boolean> {
    if (!this.prisma.watchtowerJob?.findMany) return false;
    const since = new Date(Date.now() - ANIME_BREAKER_WINDOW_MS);
    const recent = await this.prisma.watchtowerJob.findMany({
      where: {
        type: JOB_TYPE.EXTRACT_EPISODE,
        status: { in: ['DONE', 'FAILED', 'DEAD'] },
        updatedAt: { gte: since },
        payload: { path: ['animeId'], equals: animeId },
      },
      select: { status: true, lastError: true },
      orderBy: { updatedAt: 'desc' },
      take: ANIME_BREAKER_FAILURE_THRESHOLD,
    });
    if (recent.length < ANIME_BREAKER_FAILURE_THRESHOLD) return false;
    return recent.every(
      (job) =>
        job.status !== 'DONE' &&
        (job.lastError ?? '').includes(ANIME_BREAKER_ERROR_FRAGMENT),
    );
  }

  private async isExtractRejected(input: EnqueueInput): Promise<boolean> {
    if (input.type !== JOB_TYPE.EXTRACT_EPISODE || input.force) return false;
    const p = input.payload as {
      episodeUrl?: string;
      animeId?: string;
      episodeNumber?: number;
    } | null;
    if (p?.episodeUrl && this.health) {
      const sourceId = sourceIdFromEpisodeUrl(p.episodeUrl);
      if (sourceId && (await this.health.isDisabled(sourceId))) {
        this.logger.debug(
          `enqueue skip: fonte desabilitada (${sourceId}) para ${input.dedupeKey}`,
        );
        return true;
      }
    }
    if (
      p?.animeId &&
      (input.priority === undefined || input.priority >= 50) &&
      (await this.isAnimeCircuitOpen(p.animeId))
    ) {
      this.logger.debug(
        `enqueue skip: circuit breaker aberto para anime ${p.animeId} (${input.dedupeKey})`,
      );
      return true;
    }
    if (
      p?.animeId &&
      typeof p.episodeNumber === 'number' &&
      this.prisma.anime?.findUnique
    ) {
      const anime = await this.prisma.anime.findUnique({
        where: { id: p.animeId },
        select: { status: true, episodeCount: true },
      });
      if (
        anime?.status === 'FINALIZADO' &&
        (anime.episodeCount ?? 0) > 0 &&
        p.episodeNumber > (anime.episodeCount ?? 0) + 2
      ) {
        this.logger.debug(
          `enqueue skip: ep ${p.episodeNumber} > episodeCount+2 (${anime.episodeCount}) para ${input.dedupeKey}`,
        );
        return true;
      }
    }
    return false;
  }

  private async isBacklogFull(
    type: string,
    priority: number,
    force?: boolean,
    bypassBackpressure?: boolean,
  ): Promise<boolean> {
    if (force || bypassBackpressure || priority <= 50) return false;
    if (type === JOB_TYPE.EXTRACT_EPISODE) {
      const maxPending = envPositiveInt(
        'WT_EXTRACT_MAX_PENDING',
        DEFAULT_EXTRACT_MAX_PENDING,
      );
      const pending = await this.prisma.watchtowerJob.count({
        where: { type: JOB_TYPE.EXTRACT_EPISODE, status: 'PENDING' },
      });
      return pending >= maxPending;
    }
    if (type === JOB_TYPE.SCAN_CATALOG) {
      const maxPending = envPositiveInt(
        'WT_SCAN_MAX_PENDING',
        DEFAULT_SCAN_MAX_PENDING,
      );
      const pending = await this.prisma.watchtowerJob.count({
        where: { type: JOB_TYPE.SCAN_CATALOG, status: 'PENDING' },
      });
      return pending >= maxPending;
    }
    return false;
  }

  async enqueue(input: EnqueueInput): Promise<void> {
    const nextRunAt = new Date();
    // Backfill priorizado: se o payload referencia um anime da lista
    // PRIORITY_SLUGS, o job entra com prioridade urgente (PRIORITY_BOOST).
    const slug = (input.payload as { slug?: string } | null)?.slug ?? null;
    const priority = priorityForSlug(slug, input.priority ?? 100);
    const maxAttempts =
      input.maxAttempts ?? defaultMaxAttempts(input.type, priority);

    if (await this.isExtractRejected(input)) return;

    const existing = await this.prisma.watchtowerJob.findUnique({
      where: {
        type_dedupeKey: { type: input.type, dedupeKey: input.dedupeKey },
      },
      select: {
        id: true,
        status: true,
        priority: true,
        payload: true,
        updatedAt: true,
      },
    });

    if (existing) {
      // Payload e lock de um job em execução pertencem ao worker que o claimou.
      const payload = existing.payload;

      if (existing.status === 'RUNNING') return;

      if (existing.status === 'DEAD') {
        const ageMs = existing.updatedAt
          ? Date.now() - existing.updatedAt.getTime()
          : DEAD_RESURRECT_MS;
        if (!input.force && ageMs < DEAD_RESURRECT_MS) return;
        if (
          await this.isBacklogFull(
            input.type,
            priority,
            input.force,
            input.bypassBackpressure,
          )
        )
          return;
        await this.prisma.watchtowerJob.updateMany({
          where: { id: existing.id, status: 'DEAD' },
          data: {
            status: 'PENDING',
            nextRunAt,
            attempts: 0,
            lastError: null,
            lockedBy: null,
            lockedAt: null,
            payload: input.payload as object,
            priority,
            maxAttempts,
          },
        });
      } else if (existing.status === 'DONE') {
        if (input.type === JOB_TYPE.SCAN_CATALOG && !input.force) {
          const ageMs = existing.updatedAt
            ? Date.now() - existing.updatedAt.getTime()
            : Infinity;
          const cooldown = scanCooldownMs(input.payload ?? existing.payload);
          if (ageMs < cooldown) return;
        }
        if (
          await this.isBacklogFull(
            input.type,
            priority,
            input.force,
            input.bypassBackpressure,
          )
        )
          return;
        await this.prisma.watchtowerJob.updateMany({
          where: { id: existing.id, status: 'DONE' },
          data: {
            status: 'PENDING',
            nextRunAt,
            attempts: 0,
            lastError: null,
            lockedBy: null,
            lockedAt: null,
            payload: input.payload as object,
            priority,
            maxAttempts,
          },
        });
      } else {
        const previousPayload =
          typeof payload === 'object' && payload !== null
            ? (payload as Record<string, unknown>)
            : null;
        const nextPayload =
          previousPayload && 'rustFallbackAt' in previousPayload
            ? {
                ...((input.payload ?? {}) as Record<string, unknown>),
                rustEligible: false,
                rustFallbackAt: previousPayload.rustFallbackAt,
              }
            : input.payload;
        await this.prisma.watchtowerJob.updateMany({
          where: { id: existing.id, status: 'PENDING' },
          data: {
            payload: nextPayload as object,
            priority: Math.min(existing.priority ?? 100, priority),
          },
        });
      }
      return;
    }

    if (
      await this.isBacklogFull(
        input.type,
        priority,
        input.force,
        input.bypassBackpressure,
      )
    )
      return;

    try {
      await this.prisma.watchtowerJob.create({
        data: {
          type: input.type,
          dedupeKey: input.dedupeKey,
          payload: input.payload as object,
          priority,
          maxAttempts,
          nextRunAt,
        },
      });
    } catch (err) {
      // P2002 = unique constraint violation (dedupe race — another worker
      // inserted the same type+dedupeKey between our findUnique and create).
      if ((err as { code?: string })?.code === 'P2002') return;
      this.logger.error(
        `enqueue failed for ${input.type}:${input.dedupeKey}: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }
  }

  /**
   * Continuação owned: o worker ainda dono (lockedBy) transforma o próprio
   * job RUNNING em PENDING com novo payload (cursor) e nextRunAt. Garante
   * apenas UM job singleton ativo no sistema — sem criar nova row e sem
   * clobberar o lock de outra instância. É a primitiva que sustenta
   * paginação keyset (syncSchedules) sem race nem duplicação.
   *
   * Se o lock já não pertence ao caller (stale reap, restart), retorna false
   * e nada é alterado — o caller pode ignorar ou logar.
   */
  async reschedule(
    id: string,
    lockedBy: string,
    payload: unknown,
    nextRunAt: Date,
  ): Promise<boolean> {
    const r = await this.prisma.watchtowerJob.updateMany({
      where: { id, lockedBy, status: 'RUNNING' },
      data: {
        status: 'PENDING',
        payload: payload as object,
        nextRunAt,
        lockedBy: null,
        lockedAt: null,
        lastError: null,
      },
    });
    return r.count > 0;
  }

  /** Insere/atualiza vários jobs em uma única ida ao PostgreSQL. */
  async enqueueMany(
    inputs: EnqueueInput[],
    maxPendingRepairs?: number,
  ): Promise<string[]> {
    if (inputs.length === 0) return [];
    const unique = new Map<string, EnqueueInput>();
    for (const input of inputs) {
      const key = `${input.type}:${input.dedupeKey}`;
      const existing = unique.get(key);
      if (
        !existing ||
        (input.priority ?? 100) < (existing.priority ?? 100) ||
        (input.force && !existing.force)
      ) {
        unique.set(key, input);
      }
    }

    // Rejeita EXTRACT_EPISODE de fontes desabilitadas ou episódios fora do limite.
    let candidates = [...unique.values()];
    if (this.health) {
      const disabledCache = new Map<string, boolean>();
      const filtered: EnqueueInput[] = [];
      for (const input of candidates) {
        if (input.type === JOB_TYPE.EXTRACT_EPISODE && !input.force) {
          const url = (input.payload as { episodeUrl?: string } | null)
            ?.episodeUrl;
          const sourceId = url ? sourceIdFromEpisodeUrl(url) : null;
          if (sourceId) {
            let disabled = disabledCache.get(sourceId);
            if (disabled === undefined) {
              disabled = await this.health.isDisabled(sourceId);
              disabledCache.set(sourceId, disabled);
            }
            if (disabled) continue;
          }
        }
        filtered.push(input);
      }
      candidates = filtered;
    }

    const extractAnimeIds = [
      ...new Set(
        candidates
          .filter((i) => i.type === JOB_TYPE.EXTRACT_EPISODE && !i.force)
          .map((i) => (i.payload as { animeId?: string } | null)?.animeId)
          .filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          ),
      ),
    ];
    if (extractAnimeIds.length > 0) {
      const breakerCache = new Map<string, boolean>();
      const filteredByBreaker: EnqueueInput[] = [];
      for (const input of candidates) {
        if (
          input.type === JOB_TYPE.EXTRACT_EPISODE &&
          !input.force &&
          (input.priority === undefined || input.priority >= 50)
        ) {
          const animeId = (input.payload as { animeId?: string } | null)
            ?.animeId;
          if (animeId) {
            let open = breakerCache.get(animeId);
            if (open === undefined) {
              open = await this.isAnimeCircuitOpen(animeId);
              breakerCache.set(animeId, open);
            }
            if (open) continue;
          }
        }
        filteredByBreaker.push(input);
      }
      candidates = filteredByBreaker;
    }

    if (extractAnimeIds.length > 0 && this.prisma.anime?.findMany) {
      const animes = await this.prisma.anime.findMany({
        where: { id: { in: extractAnimeIds } },
        select: { id: true, status: true, episodeCount: true },
      });
      const animeMap = new Map(animes.map((a) => [a.id, a]));
      candidates = candidates.filter((input) => {
        if (input.type !== JOB_TYPE.EXTRACT_EPISODE || input.force) return true;
        const p = input.payload as {
          animeId?: string;
          episodeNumber?: number;
        } | null;
        if (!p?.animeId || typeof p.episodeNumber !== 'number') return true;
        const anime = animeMap.get(p.animeId);
        if (
          anime?.status === 'FINALIZADO' &&
          (anime.episodeCount ?? 0) > 0 &&
          p.episodeNumber > (anime.episodeCount ?? 0) + 2
        ) {
          return false;
        }
        return true;
      });
    }

    if (candidates.length === 0) return [];

    return this.prisma.$transaction(async (tx) => {
      let selected = candidates;
      if (maxPendingRepairs !== undefined) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(991233, 2)::text`;
        const pending = await tx.watchtowerJob.count({
          where: {
            type: 'REPAIR_EPISODE',
            status: { in: ['PENDING', 'RUNNING'] },
          },
        });
        const slots = Math.max(0, maxPendingRepairs - pending);
        const bypass = selected.filter(
          (input) =>
            input.type === 'REPAIR_EPISODE' &&
            (input.bypassBackpressure || input.force),
        );
        const repairs = selected
          .filter(
            (input) =>
              input.type === 'REPAIR_EPISODE' &&
              !input.bypassBackpressure &&
              !input.force,
          )
          .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
        const other = selected.filter(
          (input) => input.type !== 'REPAIR_EPISODE',
        );
        selected = [...other, ...bypass, ...repairs.slice(0, slots)];
      }

      // Teto de backlog para backfill (jobs com priority <= 50, force ou bypassBackpressure ignoram).
      const hasBackfillExtract = selected.some(
        (i) =>
          i.type === JOB_TYPE.EXTRACT_EPISODE &&
          !i.force &&
          !i.bypassBackpressure &&
          (i.priority ?? 100) > 50,
      );
      if (hasBackfillExtract) {
        const maxExtract = envPositiveInt(
          'WT_EXTRACT_MAX_PENDING',
          DEFAULT_EXTRACT_MAX_PENDING,
        );
        const pending = await tx.watchtowerJob.count({
          where: { type: JOB_TYPE.EXTRACT_EPISODE, status: 'PENDING' },
        });
        const slots = Math.max(0, maxExtract - pending);
        const backfill = selected
          .filter(
            (i) =>
              i.type === JOB_TYPE.EXTRACT_EPISODE &&
              !i.force &&
              !i.bypassBackpressure &&
              (i.priority ?? 100) > 50,
          )
          .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
        const keep = selected.filter(
          (i) =>
            !(
              i.type === JOB_TYPE.EXTRACT_EPISODE &&
              !i.force &&
              !i.bypassBackpressure &&
              (i.priority ?? 100) > 50
            ),
        );
        selected = [...keep, ...backfill.slice(0, slots)];
      }

      const hasBackfillScan = selected.some(
        (i) =>
          i.type === JOB_TYPE.SCAN_CATALOG &&
          !i.force &&
          !i.bypassBackpressure &&
          (i.priority ?? 100) > 50,
      );
      if (hasBackfillScan) {
        const maxScan = envPositiveInt(
          'WT_SCAN_MAX_PENDING',
          DEFAULT_SCAN_MAX_PENDING,
        );
        const pending = await tx.watchtowerJob.count({
          where: { type: JOB_TYPE.SCAN_CATALOG, status: 'PENDING' },
        });
        const slots = Math.max(0, maxScan - pending);
        const backfill = selected
          .filter(
            (i) =>
              i.type === JOB_TYPE.SCAN_CATALOG &&
              !i.force &&
              !i.bypassBackpressure &&
              (i.priority ?? 100) > 50,
          )
          .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
        const keep = selected.filter(
          (i) =>
            !(
              i.type === JOB_TYPE.SCAN_CATALOG &&
              !i.force &&
              !i.bypassBackpressure &&
              (i.priority ?? 100) > 50
            ),
        );
        selected = [...keep, ...backfill.slice(0, slots)];
      }

      if (selected.length === 0) return [];

      const rows = selected.map((input) => {
        const slug = (input.payload as { slug?: string } | null)?.slug ?? null;
        const priority = priorityForSlug(slug, input.priority ?? 100);
        const maxAttempts =
          input.maxAttempts ?? defaultMaxAttempts(input.type, priority);
        return Prisma.sql`(
          ${input.type}, ${input.dedupeKey},
          CAST(${JSON.stringify(input.payload ?? {})} AS jsonb),
          ${priority},
          ${maxAttempts},
          ${Boolean(input.force)}::boolean,
          NOW()
        )`;
      });
      const inserted = await tx.$queryRaw<Array<{ dedupeKey: string }>>`
        INSERT INTO "WatchtowerJob"
          ("id", "type", "dedupeKey", "payload", "priority", "maxAttempts",
           "nextRunAt", "createdAt", "updatedAt")
        SELECT gen_random_uuid()::text, v.type, v.dedupe_key, v.payload,
               v.priority::int, v.max_attempts::int, v.next_run_at, NOW(), NOW()
        FROM (VALUES ${Prisma.join(rows)})
          AS v(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
        ON CONFLICT ("type", "dedupeKey") DO UPDATE SET
          "payload" = CASE
            WHEN "WatchtowerJob"."status" = 'RUNNING'
            THEN "WatchtowerJob"."payload"
            WHEN "WatchtowerJob"."status" = 'PENDING'
              AND "WatchtowerJob"."payload" ? 'rustFallbackAt'
            THEN EXCLUDED."payload" || jsonb_build_object(
              'rustEligible', false,
              'rustFallbackAt', "WatchtowerJob"."payload"->'rustFallbackAt'
            )
            WHEN "WatchtowerJob"."status" = 'DEAD'
              AND NOT (
                (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
              )
            THEN "WatchtowerJob"."payload"
            WHEN "WatchtowerJob"."status" = 'DONE'
              AND "WatchtowerJob"."type" = 'SCAN_CATALOG'
              AND NOT (
                (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') = 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '6 hours'
                )
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') IS DISTINCT FROM 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '7 days'
                )
              )
            THEN "WatchtowerJob"."payload"
            ELSE EXCLUDED."payload"
          END,
          "priority" = LEAST("WatchtowerJob"."priority", EXCLUDED."priority"),
          "status" = CASE
            WHEN "WatchtowerJob"."status" = 'DEAD'
              AND (
                (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
              )
            THEN 'PENDING'
            WHEN "WatchtowerJob"."status" = 'DONE'
              AND (
                "WatchtowerJob"."type" <> 'SCAN_CATALOG'
                OR (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') = 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '6 hours'
                )
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') IS DISTINCT FROM 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '7 days'
                )
              )
            THEN 'PENDING'
            ELSE "WatchtowerJob"."status"
          END,
          "attempts" = CASE
            WHEN "WatchtowerJob"."status" = 'DEAD'
              AND (
                (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
              )
            THEN 0
            WHEN "WatchtowerJob"."status" = 'DONE'
              AND (
                "WatchtowerJob"."type" <> 'SCAN_CATALOG'
                OR (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') = 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '6 hours'
                )
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') IS DISTINCT FROM 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '7 days'
                )
              )
            THEN 0
            ELSE "WatchtowerJob"."attempts"
          END,
          "nextRunAt" = CASE
            WHEN "WatchtowerJob"."status" = 'DEAD'
              AND (
                (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
              )
            THEN NOW()
            WHEN "WatchtowerJob"."status" = 'DONE'
              AND (
                "WatchtowerJob"."type" <> 'SCAN_CATALOG'
                OR (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                  AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                  WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') = 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '6 hours'
                )
                OR (
                  COALESCE(EXCLUDED."payload"->>'status', "WatchtowerJob"."payload"->>'status') IS DISTINCT FROM 'LANCAMENTO'
                  AND "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '7 days'
                )
              )
            THEN NOW()
            ELSE "WatchtowerJob"."nextRunAt"
          END,
          "lastError" = CASE
            WHEN "WatchtowerJob"."status" = 'DONE'
              OR (
                "WatchtowerJob"."status" = 'DEAD'
                AND (
                  (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                    AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                    WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                  OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
                )
              )
            THEN NULL
            ELSE "WatchtowerJob"."lastError"
          END,
          "lockedBy" = CASE
            WHEN "WatchtowerJob"."status" = 'DONE'
              OR (
                "WatchtowerJob"."status" = 'DEAD'
                AND (
                  (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                    AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                    WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                  OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
                )
              )
            THEN NULL
            ELSE "WatchtowerJob"."lockedBy"
          END,
          "lockedAt" = CASE
            WHEN "WatchtowerJob"."status" = 'DONE'
              OR (
                "WatchtowerJob"."status" = 'DEAD'
                AND (
                  (SELECT bool_or(v2.force_flag::boolean) FROM (VALUES ${Prisma.join(rows)})
                    AS v2(type, dedupe_key, payload, priority, max_attempts, force_flag, next_run_at)
                    WHERE v2.type = "WatchtowerJob"."type" AND v2.dedupe_key = "WatchtowerJob"."dedupeKey")
                  OR "WatchtowerJob"."updatedAt" < NOW() - INTERVAL '30 days'
                )
              )
            THEN NULL
            ELSE "WatchtowerJob"."lockedAt"
          END,
          "updatedAt" = NOW()
        RETURNING "dedupeKey"
      `;
      return inserted.map((row) => row.dedupeKey);
    });
  }

  /**
   * Claim N slots de scrape, no máximo 1 scan de catálogo e um controle se devidos.
   *
   * Reserva 1 slot para jobs urgentes/lançamentos (priority <= 50), limita
   * SCAN_CATALOG a no máximo 1 slot por batch e ordena diretamente por
   * ("priority", "nextRunAt", "createdAt") para aproveitar o índice parcial
   * idx_wt_job_pending_claim.
   */
  async claimBatch(
    limit: number,
    rustRepairEnabled = false,
    options?: { maxPriority?: number },
  ): Promise<WatchtowerJobRow[]> {
    const lockId = crypto.randomUUID();
    const batchSize = Math.max(0, limit);
    if (batchSize === 0) return [];
    if (options?.maxPriority !== undefined) {
      const maxPriority = options.maxPriority;
      return this.prisma.$queryRaw<WatchtowerJobRow[]>`
        WITH candidates AS (
          SELECT "id" FROM "WatchtowerJob"
          WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
            AND "priority" <= ${maxPriority}
          ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${batchSize}
        )
        UPDATE "WatchtowerJob" AS job
        SET "status" = 'RUNNING', "lockedBy" = ${lockId},
            "lockedAt" = NOW(), "updatedAt" = NOW()
        FROM candidates
        WHERE job."id" = candidates."id"
        RETURNING job.*
      `;
    }
    const repairSlots = batchSize > 1 ? 1 : 0;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(991233, 3)::text`;
      const runningCatalogScans = await tx.watchtowerJob.count({
        where: { type: JOB_TYPE.SCAN_CATALOG, status: 'RUNNING' },
      });
      const catalogSlots = runningCatalogScans >= 1 ? 0 : 1;

      return tx.$queryRaw<WatchtowerJobRow[]>`
      WITH control_candidates AS (
        SELECT "id" FROM "WatchtowerJob"
        WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
          AND "type" IN (${Prisma.join([...CONTROL_JOB_TYPES])})
        ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      ),
      urgent_candidates AS (
        SELECT "id" FROM "WatchtowerJob"
        WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
          AND "priority" <= 50
          AND "type" NOT IN (
            ${Prisma.join([...CONTROL_JOB_TYPES])}, ${JOB_TYPE.SCAN_CATALOG}
          )
        ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      ),
      catalog_candidates AS (
        SELECT "id" FROM "WatchtowerJob"
        WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
          AND "type" = ${JOB_TYPE.SCAN_CATALOG}
          AND "id" NOT IN (SELECT "id" FROM urgent_candidates)
        ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${catalogSlots}
      ),
      repair_candidates AS (
        SELECT "id" FROM "WatchtowerJob"
        WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
          AND "type" = 'REPAIR_EPISODE'
          AND "id" NOT IN (SELECT "id" FROM urgent_candidates)
          AND (
            NOT ${rustRepairEnabled}
            OR "payload"->>'rustEligible' IS DISTINCT FROM 'true'
            OR NOT EXISTS (
              SELECT 1 FROM pg_locks
              WHERE locktype = 'advisory' AND granted
                AND classid = 991233::oid AND objid = 1::oid AND objsubid = 2
            )
          )
        ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${repairSlots}
      ),
      reserved_candidates AS (
        SELECT "id" FROM control_candidates
        UNION
        SELECT "id" FROM urgent_candidates
        UNION
        SELECT "id" FROM catalog_candidates
        UNION
        SELECT "id" FROM repair_candidates
      ),
      regular_candidates AS (
        SELECT "id" FROM "WatchtowerJob"
        WHERE "status" = 'PENDING' AND "nextRunAt" <= NOW()
          AND "type" NOT IN (
            ${Prisma.join([...CONTROL_JOB_TYPES])}, ${JOB_TYPE.SCAN_CATALOG}
          )
          AND (
            NOT ${rustRepairEnabled}
            OR "type" NOT IN ('REPAIR_EPISODE', 'EXTRACT_EPISODE')
            OR "payload"->>'rustEligible' IS DISTINCT FROM 'true'
            OR NOT EXISTS (
              SELECT 1 FROM pg_locks
              WHERE locktype = 'advisory' AND granted
                AND classid = 991233::oid AND objid = 1::oid AND objsubid = 2
            )
          )
          AND "id" NOT IN (SELECT "id" FROM reserved_candidates)
        ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT GREATEST(
          0,
          ${batchSize}
            - (SELECT COUNT(*) FROM repair_candidates)
            - (SELECT COUNT(*) FROM urgent_candidates)
        )
      ),
      candidates AS (
        SELECT "id" FROM reserved_candidates
        UNION ALL
        SELECT "id" FROM regular_candidates
      )
      UPDATE "WatchtowerJob" AS job
      SET "status" = 'RUNNING', "lockedBy" = ${lockId},
          "lockedAt" = NOW(), "updatedAt" = NOW()
      FROM candidates
      WHERE job."id" = candidates."id"
      RETURNING job.*
    `;
    });
  }

  /** TTL cleanup: remove jobs DONE > 3 dias e DEAD > 14 dias. */
  async cleanupOldJobs(): Promise<{
    deletedDone: number;
    deletedDead: number;
  }> {
    const now = Date.now();
    const doneCutoff = new Date(now - DONE_TTL_MS);
    const deadCutoff = new Date(now - DEAD_TTL_MS);
    const [doneRes, deadRes] = await Promise.all([
      this.prisma.watchtowerJob.deleteMany({
        where: { status: 'DONE', updatedAt: { lt: doneCutoff } },
      }),
      this.prisma.watchtowerJob.deleteMany({
        where: { status: 'DEAD', updatedAt: { lt: deadCutoff } },
      }),
    ]);
    this.logger.log(
      `cleanupOldJobs: ${doneRes.count} DONE (>3d) e ${deadRes.count} DEAD (>14d) removidos`,
    );
    return { deletedDone: doneRes.count, deletedDead: deadRes.count };
  }

  /** Marca job como DONE, limpa lock. Guarda lockedBy p/ checar ownership. */
  async complete(id: string, lockedBy: string): Promise<void> {
    const r = await this.prisma.watchtowerJob.updateMany({
      where: { id, lockedBy, status: 'RUNNING' },
      data: { status: 'DONE', lockedBy: null, lockedAt: null, lastError: null },
    });
    if (r.count === 0) {
      // Job foi reapado/claimado por outra instância — não clobber.
      this.logger.debug(
        `complete skip: job ${id} não está mais lockedBy ${lockedBy}`,
      );
    }
  }

  /** Marca falha: reenfileira com backoff ou marca DEAD se esgotou tentativas. */
  async fail(id: string, lockedBy: string, error: string): Promise<void> {
    const job = await this.prisma.watchtowerJob.findUnique({
      where: { id },
      select: { attempts: true, maxAttempts: true, lockedBy: true },
    });
    if (!job) return;
    // Outra instância já resetou/claimou — não clobber.
    if (job.lockedBy !== lockedBy) {
      this.logger.debug(
        `fail skip: job ${id} lockedBy diverge (esperado ${lockedBy}, atual ${job.lockedBy})`,
      );
      return;
    }

    const newAttempts = job.attempts + 1;
    const isDead = newAttempts >= job.maxAttempts;
    const backoff = this.backoffMs(job.attempts);

    const updated = await this.prisma.watchtowerJob.updateMany({
      where: { id, lockedBy, status: 'RUNNING' },
      data: {
        status: isDead ? 'DEAD' : 'PENDING',
        attempts: newAttempts,
        lastError: error.slice(0, 2000),
        nextRunAt: isDead ? undefined : new Date(Date.now() + backoff),
        lockedBy: null,
        lockedAt: null,
      },
    });
    if (updated.count === 0) return;
  }

  /** Estatísticas da fila (p/ admin/status). */
  async stats(): Promise<Record<string, number>> {
    const rows = await this.prisma.watchtowerJob.groupBy({
      by: ['status'],
      _count: true,
    });
    const out: Record<string, number> = {};
    for (const r of rows) out[r.status] = r._count;
    return out;
  }

  /** Reset de jobs RUNNING presos (crash/restart). Incrementa attempts e
   * marca DEAD se esgotou maxAttempts (evita loop infinito de restart). */
  async reapStale(
    maxAgeMs: number,
    controlMaxAgeMs = maxAgeMs,
  ): Promise<number> {
    const now = Date.now();
    const cutoff = new Date(now - maxAgeMs);
    const controlCutoff = new Date(now - controlMaxAgeMs);
    const rows = await this.prisma.$queryRaw<Array<{ status: string }>>`
      UPDATE "WatchtowerJob"
      SET "attempts" = "attempts" + 1,
          "status" = CASE
            WHEN "attempts" + 1 >= "maxAttempts" THEN 'DEAD'
            ELSE 'PENDING'
          END,
          "nextRunAt" = CASE
            WHEN "attempts" + 1 >= "maxAttempts" THEN "nextRunAt"
            ELSE NOW() + (
              LEAST(3600000, 30000 * POWER(2, "attempts"))::text ||
              ' milliseconds'
            )::interval
          END,
          "lockedBy" = NULL, "lockedAt" = NULL,
          "lastError" = 'stale reap (worker crashed/timeout)',
          "updatedAt" = NOW()
      WHERE "status" = 'RUNNING' AND "lockedAt" < CASE
        WHEN "type" IN (${Prisma.join([...CONTROL_JOB_TYPES])})
          THEN ${controlCutoff}::timestamp
        ELSE ${cutoff}::timestamp
      END
      RETURNING "status"
    `;
    const dead = rows.filter(({ status }) => status === 'DEAD').length;
    const pending = rows.length - dead;
    this.logger.log(
      `reapStale: ${rows.length} resetados (${pending} -> PENDING, ${dead} -> DEAD)`,
    );
    return rows.length;
  }

  /** Backoff exponencial (fonte única em watchtower.types). */
  private backoffMs(attempts: number): number {
    return nextBackoffMs(attempts);
  }
}

export interface WatchtowerJobRow {
  id: string;
  type: string;
  dedupeKey: string;
  payload: unknown;
  status: string;
  priority: number;
  attempts: number;
  maxAttempts: number;
  nextRunAt: Date;
  lastError: string | null;
  lockedBy: string | null;
  lockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

import { spawn } from 'node:child_process';
import { Injectable } from '@nestjs/common';

export const RECONCILER_PROTOCOL_VERSION = 1;
const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;
const DEFAULT_RECONCILER_BIN = '/usr/local/bin/anime-reconciler';
const DEFAULT_TIMEOUT_MS = 15_000;

export type ReconcilerProvider = 'ANILIST' | 'MAL' | 'TMDB';
export type ReconcilerRelation = 'EXACT' | 'PART_OF';
export type ReconcilerDecisionKind = 'AUTO_MATCH' | 'NEEDS_REVIEW' | 'REJECT';

export interface ReconcilerThresholds {
  autoMatch: number;
  review: number;
  minGap: number;
}

export interface ReconcilerSourceKey {
  provider: string;
  externalId: string;
}

export interface ReconcilerCandidateInput {
  provider: string;
  externalId: string;
  relation?: ReconcilerRelation;
  season?: number | null;
  title: string;
  aliases?: string[];
  year?: number | null;
  studios?: string[];
  format?: string | null;
  episodeCount?: number | null;
  knownLinks?: ReconcilerSourceKey[];
}

export interface ReconcilerItemInput {
  animeId: string;
  title: string;
  aliases?: string[];
  year?: number | null;
  studios?: string[];
  format?: string | null;
  episodeCount?: number | null;
  knownLinks?: ReconcilerSourceKey[];
  relation?: ReconcilerRelation;
  season?: number | null;
  candidates: ReconcilerCandidateInput[];
}

export interface ReconcileBatchRequest {
  protocolVersion: number;
  thresholds?: ReconcilerThresholds;
  items: ReconcilerItemInput[];
}

export interface ReconcilerScoreComponent {
  component: string;
  score: number;
}

export interface ReconcilerCandidateDecision {
  provider: ReconcilerProvider;
  externalId: string;
  relation: ReconcilerRelation;
  season: number | null;
  score: number;
  breakdown: ReconcilerScoreComponent[];
}

export interface ReconcilerItemResult {
  animeId: string;
  decision: ReconcilerDecisionKind;
  blockingKeys: string[];
  matched: ReconcilerCandidateDecision | null;
  candidates: ReconcilerCandidateDecision[];
}

export interface ReconcileBatchResponse {
  protocolVersion: number;
  thresholds: ReconcilerThresholds;
  results: ReconcilerItemResult[];
}

const VALID_PROVIDERS = new Set<string>(['ANILIST', 'MAL', 'TMDB']);
const VALID_RELATIONS = new Set<string>(['EXACT', 'PART_OF']);
const VALID_DECISIONS = new Set<string>([
  'AUTO_MATCH',
  'NEEDS_REVIEW',
  'REJECT',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScoreInRange(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function parseCandidateDecision(value: unknown): ReconcilerCandidateDecision {
  if (!isRecord(value)) {
    throw new Error(
      'Saída inválida do anime-reconciler: candidato malformado.',
    );
  }
  const { provider, externalId, relation, season, score, breakdown } = value;
  if (typeof provider !== 'string' || !VALID_PROVIDERS.has(provider)) {
    throw new Error('Saída inválida do anime-reconciler: provider inválido.');
  }
  if (typeof externalId !== 'string' || externalId.trim().length === 0) {
    throw new Error('Saída inválida do anime-reconciler: externalId inválido.');
  }
  if (typeof relation !== 'string' || !VALID_RELATIONS.has(relation)) {
    throw new Error('Saída inválida do anime-reconciler: relation inválida.');
  }
  if (
    season !== null &&
    season !== undefined &&
    (typeof season !== 'number' || !Number.isInteger(season) || season <= 0)
  ) {
    throw new Error('Saída inválida do anime-reconciler: season inválida.');
  }
  if (!isScoreInRange(score)) {
    throw new Error(
      'Saída inválida do anime-reconciler: score fora do intervalo [0, 1].',
    );
  }
  if (!Array.isArray(breakdown)) {
    throw new Error('Saída inválida do anime-reconciler: breakdown inválido.');
  }
  const parsedBreakdown: ReconcilerScoreComponent[] = breakdown.map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry.component !== 'string' ||
      !isScoreInRange(entry.score)
    ) {
      throw new Error(
        'Saída inválida do anime-reconciler: componente de score inválido.',
      );
    }
    return { component: entry.component, score: entry.score };
  });

  return {
    provider: provider as ReconcilerProvider,
    externalId,
    relation: relation as ReconcilerRelation,
    season: typeof season === 'number' ? season : null,
    score,
    breakdown: parsedBreakdown,
  };
}

export function validateReconcileBatchResponse(
  raw: unknown,
): ReconcileBatchResponse {
  if (!isRecord(raw)) {
    throw new Error(
      'Saída inválida do anime-reconciler: payload não é objeto.',
    );
  }
  if (raw.protocolVersion !== RECONCILER_PROTOCOL_VERSION) {
    throw new Error(
      `Versão de protocolo desconhecida do anime-reconciler: ${String(raw.protocolVersion)}`,
    );
  }
  if (
    !isRecord(raw.thresholds) ||
    !isScoreInRange(raw.thresholds.autoMatch) ||
    !isScoreInRange(raw.thresholds.review) ||
    !isScoreInRange(raw.thresholds.minGap)
  ) {
    throw new Error(
      'Saída inválida do anime-reconciler: thresholds inválidos.',
    );
  }
  if (!Array.isArray(raw.results)) {
    throw new Error('Saída inválida do anime-reconciler: results ausente.');
  }

  const results: ReconcilerItemResult[] = raw.results.map((entry) => {
    if (!isRecord(entry)) {
      throw new Error('Saída inválida do anime-reconciler: item malformado.');
    }
    const { animeId, decision, blockingKeys, matched, candidates } = entry;
    if (typeof animeId !== 'string' || animeId.trim().length === 0) {
      throw new Error('Saída inválida do anime-reconciler: animeId inválido.');
    }
    if (typeof decision !== 'string' || !VALID_DECISIONS.has(decision)) {
      throw new Error('Saída inválida do anime-reconciler: decision inválida.');
    }
    if (
      !Array.isArray(blockingKeys) ||
      !blockingKeys.every((key) => typeof key === 'string')
    ) {
      throw new Error(
        'Saída inválida do anime-reconciler: blockingKeys inválidas.',
      );
    }
    if (!Array.isArray(candidates)) {
      throw new Error(
        'Saída inválida do anime-reconciler: candidates inválido.',
      );
    }
    const parsedMatched =
      matched === null || matched === undefined
        ? null
        : parseCandidateDecision(matched);
    if (decision === 'AUTO_MATCH' && parsedMatched === null) {
      throw new Error(
        'Saída inválida do anime-reconciler: AUTO_MATCH sem candidato.',
      );
    }
    return {
      animeId,
      decision: decision as ReconcilerDecisionKind,
      blockingKeys,
      matched: parsedMatched,
      candidates: candidates.map(parseCandidateDecision),
    };
  });

  return {
    protocolVersion: RECONCILER_PROTOCOL_VERSION,
    thresholds: {
      autoMatch: raw.thresholds.autoMatch,
      review: raw.thresholds.review,
      minGap: raw.thresholds.minGap,
    },
    results,
  };
}

export function runAnimeReconciler(
  binary: string,
  request: ReconcileBatchRequest,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ReconcileBatchResponse> {
  if (request.protocolVersion !== RECONCILER_PROTOCOL_VERSION) {
    return Promise.reject(
      new Error(
        `Versão de protocolo não suportada: ${request.protocolVersion}`,
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let size = 0;
    let settled = false;

    const finish = (err: Error | null, value?: ReconcileBatchResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value!);
    };

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 250).unref();
      finish(new Error(`Timeout no anime-reconciler (${timeoutMs}ms).`));
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        child.kill('SIGKILL');
      } else {
        stdout.push(chunk);
      }
    });
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.once('error', (error) => {
      finish(error instanceof Error ? error : new Error(String(error)));
    });
    child.once('close', (code) => {
      if (size > MAX_OUTPUT_BYTES) {
        finish(new Error('Saída do anime-reconciler excedeu o limite.'));
        return;
      }
      if (code !== 0) {
        const stderrText = Buffer.concat(stderr).toString('utf8').trim();
        finish(
          new Error(
            stderrText
              ? stderrText.slice(0, 500)
              : `anime-reconciler encerrou com código ${String(code)}`,
          ),
        );
        return;
      }
      const rawText = Buffer.concat(stdout).toString('utf8').trim();
      if (!rawText) {
        finish(new Error('Saída vazia do anime-reconciler.'));
        return;
      }
      try {
        const parsed: unknown = JSON.parse(rawText);
        finish(null, validateReconcileBatchResponse(parsed));
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    });

    child.stdin.on('error', () => {
      // Ignora EPIPE caso o binário feche antes de consumir stdin; o close/error resolve.
    });
    child.stdin.end(JSON.stringify(request));
  });
}

@Injectable()
export class AnimeReconcilerClient {
  binaryPath(): string {
    return process.env.WT_RECONCILER_BIN?.trim() || DEFAULT_RECONCILER_BIN;
  }

  timeoutMs(): number {
    const parsed = Number(process.env.WT_RECONCILER_TIMEOUT_MS);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
  }

  async reconcileBatch(
    request: ReconcileBatchRequest,
  ): Promise<ReconcileBatchResponse> {
    return runAnimeReconciler(this.binaryPath(), request, this.timeoutMs());
  }
}

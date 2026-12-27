import type { CircuitState } from './circuit-breaker';
import type { WafReason } from './waf-detector';

export type ScrapeLayer = 'http' | 'blood' | 'chromium';

export interface ScrapeLogEntry {
  domain: string;
  layer: ScrapeLayer;
  cacheHit: boolean;
  statusCode: number | null;
  wafReason: WafReason;
  durationMs: number;
  circuitState: CircuitState;
}

export interface DomainRoutingPolicy {
  /** Hosts revisados e aprovados para escalar HTTP -> Blood Browser. */
  bloodAllowlist: ReadonlySet<string>;
  /** Hosts fixados em Chromium local (ex.: afinidade de IP / Xvfb). */
  chromiumPinnedHosts: ReadonlySet<string>;
}

/** Concorrências aprovadas pelo owner (item 34). */
export const SCRAPE_QUEUE_CONCURRENCY: Record<ScrapeLayer, number> = {
  http: 12,
  blood: 6,
  chromium: 1,
};

export const SCRAPE_QUEUE_NAMES: Record<ScrapeLayer, string> = {
  http: 'scrape:http',
  blood: 'scrape:blood',
  chromium: 'scrape:chromium',
};

/**
 * Determina a camada inicial para um domínio conforme política explícita.
 * Padrão seguro: 'http'. Nenhum host é inventado como Blood ou Chromium.
 */
export function resolveInitialLayer(
  domain: string,
  policy: DomainRoutingPolicy,
): ScrapeLayer {
  const normalized = domain.toLowerCase();
  if (policy.chromiumPinnedHosts.has(normalized)) {
    return 'chromium';
  }
  return 'http';
}

/**
 * Decide a próxima camada ao receber bloqueio/WAF com `shouldEscalate: true`.
 * HTTP -> Blood (somente se o domínio estiver na allowlist revisada).
 * Blood -> Chromium (somente se explicitamente permitido/pinado).
 */
export function resolveNextLayer(
  current: ScrapeLayer,
  domain: string,
  policy: DomainRoutingPolicy,
  shouldEscalate: boolean,
): ScrapeLayer | null {
  if (!shouldEscalate) return null;
  const normalized = domain.toLowerCase();

  if (current === 'http') {
    if (policy.bloodAllowlist.has(normalized)) return 'blood';
    if (policy.chromiumPinnedHosts.has(normalized)) return 'chromium';
    return null;
  }

  if (current === 'blood') {
    if (policy.chromiumPinnedHosts.has(normalized)) return 'chromium';
    return null;
  }

  return null;
}

export function formatScrapeLog(entry: ScrapeLogEntry): string {
  return JSON.stringify({
    event: 'scrape_attempt',
    domain: entry.domain,
    layer: entry.layer,
    cacheHit: entry.cacheHit,
    statusCode: entry.statusCode,
    wafReason: entry.wafReason,
    durationMs: entry.durationMs,
    circuitState: entry.circuitState,
  });
}

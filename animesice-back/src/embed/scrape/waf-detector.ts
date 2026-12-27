/**
 * WAF / Anti-bot / Block detection for hybrid scraping.
 *
 * Mantém `shouldEscalate` (tentar próxima camada: HTTP -> Blood -> Chromium)
 * estritamente SEPARADO de `shouldTripCircuit` (contabilizar falha para abrir
 * o circuit breaker do domínio).
 */

export type WafReason =
  | 'cloudflare_challenge'
  | 'cloudflare_turnstile'
  | 'ddos_guard'
  | 'akamai_bot'
  | 'captcha_generic'
  | 'rate_limited_429'
  | 'forbidden_403'
  | 'service_unavailable_503'
  | 'empty_body'
  | null;

export interface WafDetectionInput {
  statusCode?: number | null;
  headers?: Record<string, string | string[] | undefined>;
  body?: string;
}

export interface WafDetectionResult {
  blocked: boolean;
  wafReason: WafReason;
  /** true = vale escalar HTTP -> Blood -> Chromium (não necessariamente trip). */
  shouldEscalate: boolean;
  /** true = falha real que conta para o threshold do circuit breaker. */
  shouldTripCircuit: boolean;
}

function headerValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string,
): string {
  if (!headers) return '';
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v.join(' ') : (v ?? '');
    }
  }
  return '';
}

export function detectWafOrBlock(input: WafDetectionInput): WafDetectionResult {
  const status = input.statusCode ?? 0;
  const body = (input.body ?? '').toLowerCase();
  const server = headerValue(input.headers, 'server').toLowerCase();
  const cfMitigated = headerValue(input.headers, 'cf-mitigated').toLowerCase();

  if (status === 429) {
    return {
      blocked: true,
      wafReason: 'rate_limited_429',
      shouldEscalate: false,
      shouldTripCircuit: true,
    };
  }

  if (
    cfMitigated.includes('challenge') ||
    body.includes('cf-chl-opt') ||
    body.includes('just a moment...') ||
    body.includes('checking your browser before accessing')
  ) {
    return {
      blocked: true,
      wafReason: 'cloudflare_challenge',
      shouldEscalate: true,
      shouldTripCircuit: false,
    };
  }

  if (
    body.includes('challenges.cloudflare.com/turnstile') ||
    body.includes('cf-turnstile')
  ) {
    return {
      blocked: true,
      wafReason: 'cloudflare_turnstile',
      shouldEscalate: true,
      shouldTripCircuit: false,
    };
  }

  if (body.includes('ddos-guard') || server.includes('ddos-guard')) {
    return {
      blocked: true,
      wafReason: 'ddos_guard',
      shouldEscalate: true,
      shouldTripCircuit: false,
    };
  }

  if (
    body.includes('akamai') &&
    (status === 403 || body.includes('access denied'))
  ) {
    return {
      blocked: true,
      wafReason: 'akamai_bot',
      shouldEscalate: true,
      shouldTripCircuit: true,
    };
  }

  if (
    body.includes('g-recaptcha') ||
    body.includes('hcaptcha.com') ||
    body.includes('verify you are human')
  ) {
    return {
      blocked: true,
      wafReason: 'captcha_generic',
      shouldEscalate: true,
      shouldTripCircuit: true,
    };
  }

  if (status === 403) {
    return {
      blocked: true,
      wafReason: 'forbidden_403',
      shouldEscalate: true,
      shouldTripCircuit: true,
    };
  }

  if (status === 503) {
    return {
      blocked: true,
      wafReason: 'service_unavailable_503',
      shouldEscalate: false,
      shouldTripCircuit: true,
    };
  }

  if (
    status !== 204 &&
    status >= 200 &&
    status < 300 &&
    body.trim().length === 0
  ) {
    return {
      blocked: true,
      wafReason: 'empty_body',
      shouldEscalate: true,
      shouldTripCircuit: false,
    };
  }

  return {
    blocked: false,
    wafReason: null,
    shouldEscalate: false,
    shouldTripCircuit: false,
  };
}

import { chromium } from 'playwright';
import {
  evaluateBloodEgressUrl,
  type EgressPolicyOptions,
} from './blood-egress-policy';

export interface BloodCdpFetchOptions {
  cdpUrl: string;
  token: string;
  egress: EgressPolicyOptions;
  timeoutMs?: number;
}

export interface BloodCdpFetchResult {
  statusCode: number | null;
  html: string;
  finalUrl: string;
}

/**
 * Fetches a page using Blood Browser over authenticated CDP.
 *
 * Security invariants:
 * - Validates target URL against `evaluateBloodEgressUrl` BEFORE connecting.
 * - Uses runtime-only `token` in `Authorization: Bearer` header (never logged).
 * - Always closes `page` and `browser` in `finally`.
 */
export async function fetchWithBloodCdp(
  targetUrl: string,
  options: BloodCdpFetchOptions,
): Promise<BloodCdpFetchResult> {
  const decision = evaluateBloodEgressUrl(targetUrl, options.egress);
  if (!decision.allowed) {
    throw new Error(`Blood CDP egress blocked: ${decision.reason ?? 'denied'}`);
  }
  if (!options.token) {
    throw new Error('BLOOD_BROWSER_TOKEN is required for Blood CDP');
  }

  const base = options.cdpUrl.replace(/\/+$/, '');
  const versionRes = await fetch(`${base}/json/version`, {
    headers: { Authorization: `Bearer ${options.token}` },
  });
  if (!versionRes.ok) {
    throw new Error(`Blood CDP /json/version returned ${versionRes.status}`);
  }
  const info = (await versionRes.json()) as { webSocketDebuggerUrl?: string };
  if (!info.webSocketDebuggerUrl) {
    throw new Error('Blood CDP /json/version missing webSocketDebuggerUrl');
  }

  const browser = await chromium.connectOverCDP(info.webSocketDebuggerUrl, {
    headers: { Authorization: `Bearer ${options.token}` },
  });

  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = await context.newPage();
  try {
    const response = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: options.timeoutMs ?? 30_000,
    });
    const html = await page.content();
    return {
      statusCode: response ? response.status() : null,
      html,
      finalUrl: page.url(),
    };
  } finally {
    await page.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
}

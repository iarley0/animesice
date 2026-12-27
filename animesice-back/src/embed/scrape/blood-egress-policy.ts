/**
 * Real egress & URL validation policy for remote CDP (Blood Browser) navigation.
 *
 * Existing HTTP fetch/proxy SSRF checks do NOT automatically govern a browser
 * navigating over CDP (redirects, subresources, metadata endpoints, file://).
 * Always validate the target URL and enforce an explicit reviewed host allowlist
 * before instructing Blood Browser to navigate.
 */

export interface EgressPolicyOptions {
  /** Reviewed hostnames permitted for Blood Browser navigation. */
  allowlist: ReadonlySet<string>;
  /** Allow http://localhost / 127.0.0.1 only for local E2E fixture servers. */
  allowLocalhost?: boolean;
}

export interface EgressDecision {
  allowed: boolean;
  reason?: string;
  normalizedHost?: string;
}

const BLOCKED_EXACT_HOSTS = new Set([
  '169.254.169.254', // AWS/GCP/Azure link-local metadata
  'metadata.google.internal',
  'metadata.azure.internal',
  '0.0.0.0',
]);

function isPrivateOrLinkLocalIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = nums;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function isLocalhostHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function isBlockedIpv6(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === '::1' || h === '::') return true;
  if (h.startsWith('fc') || h.startsWith('fd')) return true; // ULA
  if (h.startsWith('fe80:')) return true; // link-local
  return false;
}

export function evaluateBloodEgressUrl(
  rawUrl: string,
  options: EgressPolicyOptions,
): EgressDecision {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: 'invalid_url' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { allowed: false, reason: `blocked_scheme:${parsed.protocol}` };
  }

  const host = parsed.hostname.toLowerCase();

  if (BLOCKED_EXACT_HOSTS.has(host)) {
    return { allowed: false, reason: 'blocked_metadata_host' };
  }

  if (options.allowLocalhost && isLocalhostHost(host)) {
    return { allowed: true, normalizedHost: host };
  }

  if (isLocalhostHost(host)) {
    return { allowed: false, reason: 'blocked_localhost' };
  }

  if (isPrivateOrLinkLocalIpv4(host) || isBlockedIpv6(host)) {
    return { allowed: false, reason: 'blocked_private_ip' };
  }

  if (!options.allowlist.has(host)) {
    return { allowed: false, reason: 'host_not_in_allowlist' };
  }

  return { allowed: true, normalizedHost: host };
}

export function parseHostAllowlist(csv?: string): Set<string> {
  const set = new Set<string>();
  if (!csv) return set;
  for (const item of csv.split(',')) {
    const trimmed = item.trim().toLowerCase();
    if (trimmed) set.add(trimmed);
  }
  return set;
}

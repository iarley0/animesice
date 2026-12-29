import { isBlockedHostname } from '../../common/ssrf';

/**
 * Real egress & URL validation policy for remote CDP (Blood Browser) navigation.
 *
 * Reuses `src/common/ssrf.ts` (`isBlockedHostname` / `net.BlockList`) for private,
 * reserved, multicast, link-local, metadata, and IPv4/IPv6 checks, and enforces
 * an explicit reviewed host allowlist before instructing Blood Browser to navigate.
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

function isLocalhostHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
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

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (options.allowLocalhost && isLocalhostHost(host)) {
    return { allowed: true, normalizedHost: host };
  }

  if (isLocalhostHost(host)) {
    return { allowed: false, reason: 'blocked_localhost' };
  }

  if (isBlockedHostname(host)) {
    return { allowed: false, reason: 'blocked_private_or_reserved' };
  }

  // Handle IPv4-mapped IPv6 literals (e.g. ::ffff:127.0.0.1)
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice('::ffff:'.length);
    if (isBlockedHostname(mapped)) {
      return { allowed: false, reason: 'blocked_private_or_reserved' };
    }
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

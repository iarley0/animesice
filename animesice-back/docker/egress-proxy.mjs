import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';

const PORT = Number(process.env.EGRESS_PROXY_PORT || 3128);
const ALLOWED_PORTS = new Set([80, 443]);
const ALLOWLIST = new Set(
  (process.env.BLOOD_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
);
const ALLOW_LOCALHOST = process.env.BLOOD_ALLOW_LOCALHOST_FIXTURES === 'true';

const BLOCKED_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.azure.internal',
  '0.0.0.0',
]);

function isLocalhost(host) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

const UPSTREAM_TIMEOUT_MS = Number(process.env.EGRESS_UPSTREAM_TIMEOUT_MS || 15_000);
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function stripHopByHop(headers) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (!HOP_BY_HOP_HEADERS.has(k.toLowerCase())) {
      out[k] = v;
    }
  }
  return out;
}

function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = nums;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isBlockedIpv6(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    h === '::1' ||
    h === '::' ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80:') ||
    h.startsWith('64:ff9b:')
  ) {
    return true;
  }
  if (h.startsWith('::ffff:')) {
    const rest = h.slice('::ffff:'.length);
    if (rest.includes('.')) {
      return isPrivateIpv4(rest);
    }
    const hexParts = rest.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isInteger(hi) && Number.isInteger(lo) && hi >= 0 && hi <= 0xffff && lo >= 0 && lo <= 0xffff) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(ipv4);
      }
    }
    // Fail closed on any malformed/unexpected ::ffff: literal.
    return true;
  }
  return false;
}

function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

function parseConnectTarget(rawTarget) {
  if (rawTarget.startsWith('[')) {
    const endBracket = rawTarget.indexOf(']');
    if (endBracket === -1) return null;
    const host = rawTarget.slice(1, endBracket).toLowerCase();
    const rest = rawTarget.slice(endBracket + 1);
    const port = rest.startsWith(':') ? Number(rest.slice(1)) : 443;
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
    return { host, port };
  }
  const idx = rawTarget.lastIndexOf(':');
  if (idx === -1) return { host: rawTarget.toLowerCase(), port: 443 };
  const host = rawTarget.slice(0, idx).toLowerCase();
  const port = Number(rawTarget.slice(idx + 1));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { host, port };
}

async function resolveAndPinHost(rawUrl, port) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, reason: 'blocked_scheme' };
  }
  if (!ALLOWED_PORTS.has(port)) {
    return { ok: false, reason: 'blocked_port' };
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTS.has(host)) return { ok: false, reason: 'blocked_metadata' };
  if (ALLOW_LOCALHOST && isLocalhost(host)) {
    return { ok: true, pinnedIp: host, host, url: u };
  }
  if (isLocalhost(host)) return { ok: false, reason: 'blocked_localhost' };
  if (net.isIP(host)) {
    if (isBlockedIp(host)) return { ok: false, reason: 'blocked_private_ip' };
    if (!ALLOWLIST.has(host)) return { ok: false, reason: 'host_not_in_allowlist' };
    return { ok: true, pinnedIp: host, host, url: u };
  }
  if (!ALLOWLIST.has(host)) return { ok: false, reason: 'host_not_in_allowlist' };
  let addrs;
  try {
    addrs = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    return { ok: false, reason: 'dns_lookup_failed' };
  }
  if (!addrs.length || (!ALLOW_LOCALHOST && addrs.some((a) => isBlockedIp(a.address)))) {
    return { ok: false, reason: 'blocked_resolved_ip' };
  }
  return { ok: true, pinnedIp: addrs[0].address, host, url: u };
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  let parsed;
  try {
    parsed = new URL(req.url || '');
  } catch {
    res.writeHead(400, { 'content-type': 'text/plain' });
    res.end('Invalid URL');
    return;
  }
  const port = Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80);
  const check = await resolveAndPinHost(req.url || '', port);
  if (!check.ok) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end(`Egress blocked: ${check.reason}`);
    return;
  }
  const up = http.request(
    {
      hostname: check.pinnedIp,
      port,
      path: `${check.url.pathname}${check.url.search}`,
      method: req.method,
      headers: { ...stripHopByHop(req.headers), host: check.url.host },
      timeout: UPSTREAM_TIMEOUT_MS,
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, stripHopByHop(upRes.headers));
      upRes.pipe(res);
    },
  );
  up.on('timeout', () => {
    up.destroy(new Error('upstream timeout'));
  });
  req.on('aborted', () => {
    up.destroy();
  });
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end('Upstream error');
  });
  req.pipe(up);
});

server.on('connect', async (req, clientSocket, head) => {
  const target = parseConnectTarget(req.url || '');
  if (!target) {
    clientSocket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    clientSocket.destroy();
    return;
  }
  const check = await resolveAndPinHost(
    `https://${target.host.includes(':') ? `[${target.host}]` : target.host}:${target.port}/`,
    target.port,
  );
  if (!check.ok) {
    clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    clientSocket.destroy();
    return;
  }
  const up = net.connect(target.port, check.pinnedIp, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length > 0) up.write(head);
    up.pipe(clientSocket);
    clientSocket.pipe(up);
  });
  up.setTimeout(UPSTREAM_TIMEOUT_MS, () => {
    up.destroy();
    clientSocket.destroy();
  });
  clientSocket.on('error', () => up.destroy());
  clientSocket.on('close', () => up.destroy());
  up.on('error', () => {
    clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    clientSocket.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`egress-proxy listening on :${PORT}`);
});

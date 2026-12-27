import http from 'node:http';
import net from 'node:net';

const PORT = Number(process.env.EGRESS_PROXY_PORT || 3128);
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

function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = nums;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

function isBlockedIpv6(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  if (h.startsWith('::ffff:')) {
    return isPrivateIpv4(h.slice('::ffff:'.length));
  }
  return false;
}

function isAllowed(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, reason: 'blocked_scheme' };
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTS.has(host)) return { ok: false, reason: 'blocked_metadata' };
  if (ALLOW_LOCALHOST && isLocalhost(host)) return { ok: true };
  if (isLocalhost(host)) return { ok: false, reason: 'blocked_localhost' };
  if (isPrivateIpv4(host) || isBlockedIpv6(host)) return { ok: false, reason: 'blocked_private_ip' };
  if (!ALLOWLIST.has(host)) return { ok: false, reason: 'host_not_in_allowlist' };
  return { ok: true };
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  const check = isAllowed(req.url || '');
  if (!check.ok) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end(`Egress blocked: ${check.reason}`);
    return;
  }
  const target = new URL(req.url);
  const up = http.request(
    {
      hostname: target.hostname,
      port: target.port || 80,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers: req.headers,
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end('Upstream error');
  });
  req.pipe(up);
});

server.on('connect', (req, clientSocket, head) => {
  const [rawHost = '', rawPort = '443'] = (req.url || '').split(':');
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  const port = Number(rawPort) || 443;
  const check = isAllowed(`https://${host}:${port}/`);
  if (!check.ok) {
    clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    clientSocket.destroy();
    return;
  }
  const up = net.connect(port, host, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length > 0) up.write(head);
    up.pipe(clientSocket);
    clientSocket.pipe(up);
  });
  up.on('error', () => {
    clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    clientSocket.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`egress-proxy listening on :${PORT}`);
});

import http from 'node:http';
import net from 'node:net';
import { isBlockedIp, resolveSafeUrl } from '../../common/ssrf';
import {
  evaluateBloodEgressUrl,
  type EgressPolicyOptions,
} from './blood-egress-policy';

const ALLOWED_TUNNEL_PORTS = new Set([80, 443]);

export function parseConnectTarget(
  rawTarget: string,
): { host: string; port: number } | null {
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

/**
 * Runtime HTTP/CONNECT egress proxy for Blood Browser.
 *
 * Enforces the approved egress policy on EVERY outgoing request (initial
 * navigation, redirects, subresources, and CONNECT tunnels for HTTPS/WS):
 * - Validates scheme, port (80/443 only), IPv6 brackets, metadata/LAN/private IPs.
 * - Resolves DNS and pins the verified IP via `resolveSafeUrl` before opening sockets.
 */
export function createBloodEgressProxyServer(
  options: EgressPolicyOptions,
): http.Server {
  const server = http.createServer((req, res) => {
    void (async () => {
      const rawUrl = req.url ?? '';
      const decision = evaluateBloodEgressUrl(rawUrl, options);
      if (!decision.allowed) {
        res.writeHead(403, { 'content-type': 'text/plain' });
        res.end(`Egress blocked: ${decision.reason ?? 'denied'}`);
        return;
      }

      let target: URL;
      try {
        target = new URL(rawUrl);
      } catch {
        res.writeHead(400, { 'content-type': 'text/plain' });
        res.end('Invalid URL');
        return;
      }

      let pinnedHost = target.hostname;
      if (!options.allowLocalhost) {
        try {
          const resolved = await resolveSafeUrl(rawUrl);
          pinnedHost = resolved.addresses[0]?.address ?? target.hostname;
        } catch {
          res.writeHead(403, { 'content-type': 'text/plain' });
          res.end('Egress blocked: dns_ssrf_rejected');
          return;
        }
      }

      const upstream = http.request(
        {
          hostname: pinnedHost,
          port: target.port || 80,
          path: `${target.pathname}${target.search}`,
          method: req.method,
          headers: { ...req.headers, host: target.host },
        },
        (upRes) => {
          res.writeHead(upRes.statusCode ?? 502, upRes.headers);
          upRes.pipe(res);
        },
      );

      upstream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(502, { 'content-type': 'text/plain' });
        }
        res.end('Upstream error');
      });

      req.pipe(upstream);
    })();
  });

  server.on('connect', (req, clientSocket, head) => {
    void (async () => {
      const parsed = parseConnectTarget(req.url ?? '');
      if (!parsed || !ALLOWED_TUNNEL_PORTS.has(parsed.port)) {
        clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        clientSocket.destroy();
        return;
      }

      const formattedHost = parsed.host.includes(':')
        ? `[${parsed.host}]`
        : parsed.host;
      const decision = evaluateBloodEgressUrl(
        `https://${formattedHost}:${parsed.port}/`,
        options,
      );
      if (
        !decision.allowed ||
        (net.isIP(parsed.host) &&
          !options.allowLocalhost &&
          isBlockedIp(parsed.host))
      ) {
        clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        clientSocket.destroy();
        return;
      }

      let pinnedIp = parsed.host;
      if (!options.allowLocalhost) {
        try {
          const resolved = await resolveSafeUrl(
            `https://${formattedHost}:${parsed.port}/`,
          );
          pinnedIp = resolved.addresses[0]?.address ?? parsed.host;
        } catch {
          clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          clientSocket.destroy();
          return;
        }
      }

      const upstreamSocket = net.connect(parsed.port, pinnedIp, () => {
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length > 0) upstreamSocket.write(head);
        upstreamSocket.pipe(clientSocket);
        clientSocket.pipe(upstreamSocket);
      });

      upstreamSocket.on('error', () => {
        clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        clientSocket.destroy();
      });
    })();
  });

  return server;
}

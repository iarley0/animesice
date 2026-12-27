import http from 'node:http';
import net from 'node:net';
import { isBlockedIp } from '../../common/ssrf';
import {
  evaluateBloodEgressUrl,
  type EgressPolicyOptions,
} from './blood-egress-policy';

/**
 * Runtime HTTP/CONNECT egress proxy for Blood Browser.
 *
 * Enforces the approved egress policy on EVERY outgoing request (initial
 * navigation, redirects, subresources, and CONNECT tunnels for HTTPS/WS):
 * - Validates scheme, metadata/LAN/private/reserved IPs, and host allowlist.
 * - Rejects disallowed targets with 403 before opening any upstream socket.
 */
export function createBloodEgressProxyServer(
  options: EgressPolicyOptions,
): http.Server {
  const server = http.createServer((req, res) => {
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

    const upstream = http.request(
      {
        hostname: target.hostname,
        port: target.port || 80,
        path: `${target.pathname}${target.search}`,
        method: req.method,
        headers: req.headers,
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
  });

  server.on('connect', (req, clientSocket, head) => {
    const targetAddr = req.url ?? '';
    const [rawHost = '', rawPort = '443'] = targetAddr.split(':');
    const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
    const port = Number(rawPort) || 443;

    const decision = evaluateBloodEgressUrl(
      `https://${host}:${port}/`,
      options,
    );
    if (
      !decision.allowed ||
      (net.isIP(host) && !options.allowLocalhost && isBlockedIp(host))
    ) {
      clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      clientSocket.destroy();
      return;
    }

    const upstreamSocket = net.connect(port, host, () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) upstreamSocket.write(head);
      upstreamSocket.pipe(clientSocket);
      clientSocket.pipe(upstreamSocket);
    });

    upstreamSocket.on('error', () => {
      clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      clientSocket.destroy();
    });
  });

  return server;
}

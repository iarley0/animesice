import http from 'node:http';
import net from 'node:net';
import {
  createBloodEgressProxyServer,
  parseConnectTarget,
} from './blood-egress-proxy';

describe('Blood egress proxy', () => {
  it('parses IPv6 CONNECT targets and rejects invalid ports', () => {
    expect(parseConnectTarget('[::1]:443')).toEqual({
      host: '::1',
      port: 443,
    });
    expect(parseConnectTarget('[2001:db8::1]:8443')).toEqual({
      host: '2001:db8::1',
      port: 8443,
    });
    expect(parseConnectTarget('example.org:443')).toEqual({
      host: 'example.org',
      port: 443,
    });
    expect(parseConnectTarget('example.org')).toEqual({
      host: 'example.org',
      port: 443,
    });
    expect(parseConnectTarget('[::1]')).toEqual({
      host: '::1',
      port: 443,
    });
    expect(parseConnectTarget('example.org:invalid')).toBeNull();
    expect(parseConnectTarget('[::1]:99999')).toBeNull();
  });

  it('blocks metadata and non-allowlisted hosts with 403 and allows fixture target', async () => {
    const fixture = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('fixture-ok');
    });
    await new Promise<void>((resolve) =>
      fixture.listen(0, '127.0.0.1', resolve),
    );
    const fixturePort = (fixture.address() as { port: number }).port;

    const proxy = createBloodEgressProxyServer({
      allowlist: new Set(['reviewed.example.org']),
      allowLocalhost: true,
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    const proxyPort = (proxy.address() as { port: number }).port;

    try {
      const blockedMetadata = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: proxyPort,
            path: 'http://169.254.169.254/latest/meta-data/',
            method: 'GET',
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end();
      });
      expect(blockedMetadata).toBe(403);

      const blockedUnlisted = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: proxyPort,
            path: 'http://unreviewed.example.org/secret',
            method: 'GET',
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end();
      });
      expect(blockedUnlisted).toBe(403);

      const allowed = await new Promise<{ status: number; body: string }>(
        (resolve, reject) => {
          const req = http.request(
            {
              host: '127.0.0.1',
              port: proxyPort,
              path: `http://127.0.0.1:${fixturePort}/ok`,
              method: 'GET',
            },
            (res) => {
              let body = '';
              res.on('data', (chunk) => {
                body += String(chunk);
              });
              res.on('end', () =>
                resolve({ status: res.statusCode ?? 0, body }),
              );
            },
          );
          req.on('error', reject);
          req.end();
        },
      );
      expect(allowed).toEqual({ status: 200, body: 'fixture-ok' });

      // Redirect hop to disallowed metadata/unlisted host is blocked with 403 by the proxy.
      const redirector = http.createServer((_req, res) => {
        res.writeHead(302, {
          location: 'http://169.254.169.254/latest/meta-data/',
        });
        res.end();
      });
      await new Promise<void>((resolve) =>
        redirector.listen(0, '127.0.0.1', resolve),
      );
      const redirPort = (redirector.address() as { port: number }).port;
      try {
        const hop1 = await new Promise<{ status: number; location?: string }>(
          (resolve, reject) => {
            const req = http.request(
              {
                host: '127.0.0.1',
                port: proxyPort,
                path: `http://127.0.0.1:${redirPort}/start`,
                method: 'GET',
              },
              (res) => {
                res.resume();
                resolve({
                  status: res.statusCode ?? 0,
                  location: res.headers.location,
                });
              },
            );
            req.on('error', reject);
            req.end();
          },
        );
        expect(hop1.status).toBe(302);
        const hop2 = await new Promise<number>((resolve, reject) => {
          const req = http.request(
            {
              host: '127.0.0.1',
              port: proxyPort,
              path: hop1.location,
              method: 'GET',
            },
            (res) => {
              res.resume();
              resolve(res.statusCode ?? 0);
            },
          );
          req.on('error', reject);
          req.end();
        });
        expect(hop2).toBe(403);
      } finally {
        redirector.close();
      }

      // CONNECT edge cases: blocked port (6379), metadata (169.254.169.254), and IPv6 loopback.
      const sendConnect = (target: string) =>
        new Promise<string>((resolve, reject) => {
          const s = net.connect(proxyPort, '127.0.0.1', () => {
            s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`);
          });
          let out = '';
          s.on('data', (c) => {
            out += c.toString();
            s.destroy();
          });
          s.on('close', () => resolve(out.split('\r\n')[0] ?? ''));
          s.on('error', reject);
        });

      expect(await sendConnect('example.org:6379')).toBe(
        'HTTP/1.1 403 Forbidden',
      );
      expect(await sendConnect('169.254.169.254:443')).toBe(
        'HTTP/1.1 403 Forbidden',
      );
      expect(await sendConnect('[::ffff:7f00:1]:443')).toBe(
        'HTTP/1.1 403 Forbidden',
      );
      expect(await sendConnect('[unclosed:443')).toBe('HTTP/1.1 403 Forbidden');
    } finally {
      proxy.close();
      fixture.close();
    }
  });

  it('rejects CONNECT to localhost when allowLocalhost is false', async () => {
    const proxy = createBloodEgressProxyServer({
      allowlist: new Set(['reviewed.example.org']),
      allowLocalhost: false,
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    const proxyPort = (proxy.address() as { port: number }).port;
    try {
      const resp = await new Promise<string>((resolve, reject) => {
        const s = net.connect(proxyPort, '127.0.0.1', () => {
          s.write('CONNECT [::1]:443 HTTP/1.1\r\nHost: [::1]:443\r\n\r\n');
        });
        let out = '';
        s.on('data', (c) => {
          out += c.toString();
          s.destroy();
        });
        s.on('close', () => resolve(out.split('\r\n')[0] ?? ''));
        s.on('error', reject);
      });
      expect(resp).toBe('HTTP/1.1 403 Forbidden');

      const getResp = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: proxyPort,
            path: 'http://127.0.0.1:4199/blocked',
            method: 'GET',
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end();
      });
      expect(getResp).toBe(403);
    } finally {
      proxy.close();
    }
  });
});

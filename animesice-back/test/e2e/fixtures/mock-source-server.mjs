import http from 'node:http';

const PORT = Number(process.env.MOCK_SOURCE_PORT || 4199);
const ETAG = '"animesice-fixture-v1"';
const LAST_MODIFIED = 'Sun, 27 Dec 2026 00:00:00 GMT';

export function createMockSourceServer() {
  return http.createServer((req, res) => {
    const url = req.url || '/';

    if (url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url === '/episode/1') {
      if (req.headers['if-none-match'] === ETAG) {
        res.writeHead(304, { ETag: ETAG, 'Last-Modified': LAST_MODIFIED });
        res.end();
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        ETag: ETAG,
        'Last-Modified': LAST_MODIFIED,
      });
      res.end('<!doctype html><html><body><video src="https://cdn.example.invalid/ep1.mp4"></video></body></html>');
      return;
    }

    if (url === '/waf/cloudflare') {
      res.writeHead(403, {
        'content-type': 'text/html; charset=utf-8',
        'cf-mitigated': 'challenge',
      });
      res.end('<html><title>Just a moment...</title></html>');
      return;
    }

    if (url === '/rate-limit') {
      res.writeHead(429, { 'content-type': 'text/plain' });
      res.end('Too Many Requests');
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not Found');
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createMockSourceServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`mock-source-server listening on http://127.0.0.1:${PORT}`);
  });
}

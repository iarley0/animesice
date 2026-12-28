import { expect, test } from '@playwright/test';

test.describe('mock source fixture API', () => {
  test('serves episode HTML with ETag and responds 304 on If-None-Match', async ({
    request,
  }) => {
    const first = await request.get('/episode/1');
    expect(first.status()).toBe(200);
    const etag = first.headers()['etag'];
    expect(etag).toBeTruthy();
    if (!etag) {
      throw new Error('Expected ETag header from /episode/1');
    }
    expect(await first.text()).toContain('ep1.mp4');

    const second = await request.get('/episode/1', {
      headers: { 'If-None-Match': etag },
    });
    expect(second.status()).toBe(304);
  });

  test('exposes WAF challenge and 429 rate-limit fixtures', async ({
    request,
  }) => {
    const waf = await request.get('/waf/cloudflare');
    expect(waf.status()).toBe(403);
    expect(waf.headers()['cf-mitigated']).toBe('challenge');

    const rl = await request.get('/rate-limit');
    expect(rl.status()).toBe(429);
  });
});

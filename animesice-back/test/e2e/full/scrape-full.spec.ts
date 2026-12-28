import { expect, test } from '@playwright/test';

test.describe('backend full checks @full', () => {
  test('verifies full episode + WAF + rate-limit fixtures @full', async ({
    request,
  }) => {
    const ep = await request.get('/episode/1');
    expect(ep.status()).toBe(200);
    expect(await ep.text()).toContain('ep1.mp4');

    const waf = await request.get('/waf/cloudflare');
    expect(waf.status()).toBe(403);

    const rl = await request.get('/rate-limit');
    expect(rl.status()).toBe(429);
  });
});

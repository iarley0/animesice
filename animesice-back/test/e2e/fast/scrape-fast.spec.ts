import { expect, test } from '@playwright/test';

test.describe('backend fast fixture checks', () => {
  test('fixture health endpoint responds ok', async ({ request }) => {
    const res = await request.get('/health');
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});

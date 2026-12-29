import { fetchWithBloodCdp } from './blood-cdp-client';

describe('fetchWithBloodCdp guards', () => {
  const egress = {
    allowlist: new Set(['reviewed.example.org']),
    allowLocalhost: false,
  };

  it('rejects disallowed egress targets before calling fetch', async () => {
    await expect(
      fetchWithBloodCdp('http://169.254.169.254/latest/meta-data/', {
        cdpUrl: 'http://127.0.0.1:9222',
        token: 'ephemeral',
        egress,
      }),
    ).rejects.toThrow('Blood CDP egress blocked');
  });

  it('rejects empty runtime token', async () => {
    await expect(
      fetchWithBloodCdp('https://reviewed.example.org/ep/1', {
        cdpUrl: 'http://127.0.0.1:9222',
        token: '',
        egress,
      }),
    ).rejects.toThrow('BLOOD_BROWSER_TOKEN is required');
  });

  it('throws when /json/version returns non-OK or lacks webSocketDebuggerUrl', async () => {
    const origFetch = global.fetch;
    try {
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 401 });
      await expect(
        fetchWithBloodCdp('https://reviewed.example.org/ep/1', {
          cdpUrl: 'http://127.0.0.1:9222/',
          token: 'ephemeral',
          egress,
        }),
      ).rejects.toThrow('/json/version returned 401');

      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      });
      await expect(
        fetchWithBloodCdp('https://reviewed.example.org/ep/1', {
          cdpUrl: 'http://127.0.0.1:9222',
          token: 'ephemeral',
          egress,
        }),
      ).rejects.toThrow('missing webSocketDebuggerUrl');
    } finally {
      global.fetch = origFetch;
    }
  });
});

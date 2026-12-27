import { DomainCircuitBreaker, InMemoryCircuitStore } from './circuit-breaker';
import { resolveNextLayer } from './hybrid-router';
import { ScrapeQueueService } from './scrape-queue.service';
import {
  UrlCacheService,
  type ScrapeUrlCacheEntry,
  type ScrapeUrlCacheRepository,
} from './url-cache.service';
import { detectWafOrBlock } from './waf-detector';

const REDIS_URL = process.env.REDIS_TEST_URL;
if (!REDIS_URL && process.env.CI === 'true') {
  throw new Error(
    'REDIS_TEST_URL is required when CI=true (no silent skip for Redis IT).',
  );
}
const describeWithRedis = REDIS_URL ? describe : describe.skip;

describeWithRedis('ScrapeQueueService live Redis integration', () => {
  it('consumes HTTP job, handles 304 cache, and escalates Cloudflare challenge to Blood', async () => {
    const cacheStore = new Map<string, ScrapeUrlCacheEntry>();
    const repo: ScrapeUrlCacheRepository = {
      findUnique: ({ where }) =>
        Promise.resolve(cacheStore.get(where.url) ?? null),
      update: ({ where, data }) => {
        const next = { ...cacheStore.get(where.url)!, ...data };
        cacheStore.set(where.url, next);
        return Promise.resolve(next);
      },
      upsert: ({ where, create }) => {
        cacheStore.set(where.url, create);
        return Promise.resolve(create);
      },
    };
    const cache = new UrlCacheService(repo);
    const breaker = new DomainCircuitBreaker(new InMemoryCircuitStore());
    const policy = {
      bloodAllowlist: new Set(['challenge.example.org']),
      chromiumPinnedHosts: new Set<string>(),
    };

    const queues = new ScrapeQueueService();
    const seen: string[] = [];
    let resolveDone: (() => void) | null = null;
    const allDone = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    queues.start(REDIS_URL!, async (job) => {
      seen.push(`${job.data.layer}:${job.data.url}`);
      if (job.data.url === 'https://challenge.example.org/ep/1') {
        if (job.data.layer === 'http') {
          const waf = detectWafOrBlock({
            statusCode: 403,
            headers: { 'cf-mitigated': 'challenge' },
            body: 'Just a moment...',
          });
          const next = resolveNextLayer(
            'http',
            job.data.domain,
            policy,
            waf.shouldEscalate,
          );
          if (next) {
            await queues.enqueue({ ...job.data, layer: next });
          }
          return { escalatedTo: next };
        }
        await cache.saveMetadata({
          url: job.data.url,
          domain: job.data.domain,
          etag: '"v1"',
          entityStatus: 'airing',
        });
        await breaker.recordSuccess(job.data.domain);
        resolveDone?.();
        return { ok: true, layer: 'blood' };
      }
      return { ok: true };
    });

    try {
      await queues.enqueue({
        url: 'https://challenge.example.org/ep/1',
        domain: 'challenge.example.org',
        layer: 'http',
      });
      await allDone;
      expect(seen).toEqual([
        'http:https://challenge.example.org/ep/1',
        'blood:https://challenge.example.org/ep/1',
      ]);
      const notModified = await cache.markNotModified(
        'https://challenge.example.org/ep/1',
        'airing',
      );
      expect(notModified.skippedParsing).toBe(true);
      expect(notModified.entry?.etag).toBe('"v1"');
    } finally {
      await queues.close();
    }
  });
});

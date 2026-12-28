import {
  evaluateBloodEgressUrl,
  parseHostAllowlist,
} from './blood-egress-policy';
import {
  ATOMIC_CLAIM_LUA,
  ATOMIC_RECORD_FAILURE_LUA,
  CIRCUIT_COOLDOWN_MS,
  CIRCUIT_FAILURE_THRESHOLD,
  DomainCircuitBreaker,
  InMemoryCircuitStore,
  RedisCircuitStore,
  applyRateLimitJitter,
} from './circuit-breaker';
import {
  SCRAPE_QUEUE_CONCURRENCY,
  SCRAPE_QUEUE_NAMES,
  formatScrapeLog,
  resolveInitialLayer,
  resolveNextLayer,
} from './hybrid-router';
import { ScrapeQueueService } from './scrape-queue.service';
import {
  PrismaUrlCacheRepository,
  SCRAPE_CACHE_TTL_MS,
  UrlCacheService,
  computeContentHash,
  type ScrapeUrlCacheEntry,
  type ScrapeUrlCacheRepository,
} from './url-cache.service';
import { detectWafOrBlock } from './waf-detector';

describe('hybrid scraping primitives', () => {
  describe('detectWafOrBlock', () => {
    it('escalates Cloudflare challenge without tripping circuit breaker', () => {
      const res = detectWafOrBlock({
        statusCode: 403,
        headers: { 'cf-mitigated': 'challenge' },
        body: '<html><title>Just a moment...</title></html>',
      });
      expect(res.blocked).toBe(true);
      expect(res.wafReason).toBe('cloudflare_challenge');
      expect(res.shouldEscalate).toBe(true);
      expect(res.shouldTripCircuit).toBe(false);
    });

    it('trips circuit breaker on 429 without escalating layer', () => {
      const res = detectWafOrBlock({
        statusCode: 429,
        body: 'Too many requests',
      });
      expect(res.blocked).toBe(true);
      expect(res.wafReason).toBe('rate_limited_429');
      expect(res.shouldEscalate).toBe(false);
      expect(res.shouldTripCircuit).toBe(true);
    });

    it('escalates turnstile and ddos-guard without tripping circuit', () => {
      expect(
        detectWafOrBlock({ body: '<div class="cf-turnstile"></div>' }),
      ).toMatchObject({
        wafReason: 'cloudflare_turnstile',
        shouldEscalate: true,
        shouldTripCircuit: false,
      });
      expect(
        detectWafOrBlock({ headers: { server: 'ddos-guard' } }),
      ).toMatchObject({
        wafReason: 'ddos_guard',
        shouldEscalate: true,
        shouldTripCircuit: false,
      });
    });

    it('returns non-blocked for healthy HTML', () => {
      expect(
        detectWafOrBlock({
          statusCode: 200,
          body: '<html><body>ok</body></html>',
        }),
      ).toEqual({
        blocked: false,
        wafReason: null,
        shouldEscalate: false,
        shouldTripCircuit: false,
      });
    });

    it('returns non-blocked for 204 No Content and trips on bare 403', () => {
      expect(detectWafOrBlock({ statusCode: 204, body: '' })).toEqual({
        blocked: false,
        wafReason: null,
        shouldEscalate: false,
        shouldTripCircuit: false,
      });
      expect(
        detectWafOrBlock({ statusCode: 403, body: 'Forbidden' }),
      ).toMatchObject({
        blocked: true,
        wafReason: 'forbidden_403',
        shouldEscalate: true,
        shouldTripCircuit: true,
      });
    });

    it('classifies akamai, generic captcha, 503, and 200 empty_body', () => {
      expect(
        detectWafOrBlock({ statusCode: 403, body: 'Akamai Access Denied' }),
      ).toMatchObject({ wafReason: 'akamai_bot', shouldTripCircuit: true });
      expect(
        detectWafOrBlock({
          statusCode: 200,
          body: '<div class="g-recaptcha">',
        }),
      ).toMatchObject({
        wafReason: 'captcha_generic',
        shouldTripCircuit: true,
      });
      expect(
        detectWafOrBlock({ statusCode: 503, body: 'Unavailable' }),
      ).toMatchObject({
        wafReason: 'service_unavailable_503',
        shouldEscalate: false,
        shouldTripCircuit: true,
      });
      expect(detectWafOrBlock({ statusCode: 200, body: '   ' })).toMatchObject({
        wafReason: 'empty_body',
        shouldEscalate: true,
        shouldTripCircuit: false,
      });
    });
  });

  describe('DomainCircuitBreaker', () => {
    it('opens at threshold 5, cools down 15m, allows single half-open probe', async () => {
      const breaker = new DomainCircuitBreaker(new InMemoryCircuitStore());
      const domain = 'example.org';
      const t0 = 1_000_000;

      for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD - 1; i++) {
        expect(await breaker.recordFailure(domain, t0)).toBe('closed');
      }
      expect(await breaker.recordFailure(domain, t0)).toBe('open');
      expect(await breaker.canExecute(domain, t0 + 1000)).toBe(false);

      // After 15m cooldown -> half-open single probe
      const tAfter = t0 + CIRCUIT_COOLDOWN_MS;
      expect(await breaker.getState(domain, tAfter)).toBe('half-open');
      expect(await breaker.canExecute(domain, tAfter)).toBe(true);
      expect(await breaker.canExecute(domain, tAfter + 10)).toBe(false);

      // Probe success closes breaker
      expect(await breaker.recordSuccess(domain)).toBe('closed');
      expect(await breaker.canExecute(domain, tAfter + 20)).toBe(true);
    });

    it('does not renew openedAt on in-flight failure while already OPEN', async () => {
      const store = new InMemoryCircuitStore();
      const breaker = new DomainCircuitBreaker(store, 2, CIRCUIT_COOLDOWN_MS);
      const t0 = 10_000;
      await breaker.recordFailure('example.org', t0);
      expect(await breaker.recordFailure('example.org', t0)).toBe('open');
      expect(await breaker.recordFailure('example.org', t0 + 5_000)).toBe(
        'open',
      );
      const snap = await store.get('example.org');
      expect(snap?.openedAt).toBe(t0);
    });

    it('invokes ATOMIC_CLAIM_LUA via redis.eval for half-open single-probe', async () => {
      const evalCalls: Array<unknown[]> = [];
      const redisStore = new RedisCircuitStore({
        get: () => Promise.resolve(null),
        set: () => Promise.resolve('OK'),
        eval: (...args) => {
          evalCalls.push(args);
          return Promise.resolve(evalCalls.length === 1 ? 1 : 0);
        },
      });
      const breaker = new DomainCircuitBreaker(redisStore);
      const [first, second] = await Promise.all([
        breaker.canExecute('example.org', 5_000),
        breaker.canExecute('example.org', 5_000),
      ]);
      expect(first).toBe(true);
      expect(second).toBe(false);
      expect(evalCalls[0]?.[0]).toBe(ATOMIC_CLAIM_LUA);
    });

    it('invokes ATOMIC_RECORD_FAILURE_LUA via redis.eval', async () => {
      const evalCalls: Array<unknown[]> = [];
      const redisStore = new RedisCircuitStore({
        get: () => Promise.resolve(null),
        set: () => Promise.resolve('OK'),
        eval: (...args) => {
          evalCalls.push(args);
          return Promise.resolve('open');
        },
      });
      const breaker = new DomainCircuitBreaker(redisStore);
      expect(await breaker.recordFailure('example.org', 9_000)).toBe('open');
      expect(evalCalls[0]?.[0]).toBe(ATOMIC_RECORD_FAILURE_LUA);
    });

    it('reopens from half-open on failure and handles malformed Redis JSON', async () => {
      const store = new InMemoryCircuitStore();
      const breaker = new DomainCircuitBreaker(store, 1, 100);
      expect(await breaker.canExecute('fresh.org', 0)).toBe(true);
      expect(await breaker.recordFailure('fresh.org', 10)).toBe('open');
      expect(await breaker.canExecute('fresh.org', 200)).toBe(true);
      expect(await breaker.recordFailure('fresh.org', 210)).toBe('open');

      const badRedis = new RedisCircuitStore({
        get: () => Promise.resolve('{not-json'),
        set: () => Promise.resolve('OK'),
      });
      expect(await badRedis.get('x.org')).toBeNull();
      await expect(
        badRedis.set('x.org', {
          state: 'closed',
          failures: 0,
          openedAt: null,
          probeInFlight: false,
        }),
      ).resolves.toBeUndefined();
    });

    it('applies +/-20% jitter to rate limit delay', () => {
      expect(applyRateLimitJitter(1000, () => 0)).toBe(800);
      expect(applyRateLimitJitter(1000, () => 0.5)).toBe(1000);
      expect(applyRateLimitJitter(1000, () => 1)).toBe(1200);
    });
  });

  describe('UrlCacheService TTLs and 304 flow', () => {
    it('defines approved TTLs (45m airing, 24h upcoming, 14d finished)', () => {
      expect(SCRAPE_CACHE_TTL_MS.airing).toBe(45 * 60 * 1000);
      expect(SCRAPE_CACHE_TTL_MS.upcoming).toBe(24 * 60 * 60 * 1000);
      expect(SCRAPE_CACHE_TTL_MS.finished).toBe(14 * 24 * 60 * 60 * 1000);
    });

    it('updates only lastCheckedAt and expiresAt on 304 Not Modified', async () => {
      const store = new Map<string, ScrapeUrlCacheEntry>();
      let lastUpdateData: Partial<ScrapeUrlCacheEntry> | null = null;
      const repo: ScrapeUrlCacheRepository = {
        findUnique: ({ where }) =>
          Promise.resolve(store.get(where.url) ?? null),
        update: ({ where, data }) => {
          lastUpdateData = data;
          const prev = store.get(where.url)!;
          const next = { ...prev, ...data };
          store.set(where.url, next);
          return Promise.resolve(next);
        },
        upsert: ({ where, create }) => {
          store.set(where.url, create);
          return Promise.resolve(create);
        },
      };

      const cache = new UrlCacheService(repo);
      const t0 = new Date('2026-12-27T00:00:00.000Z');
      await cache.saveMetadata({
        url: 'https://example.org/ep/1',
        domain: 'example.org',
        etag: '"abc"',
        lastModified: 'Sun, 27 Dec 2026 00:00:00 GMT',
        contentHash: computeContentHash('<html>ep1</html>'),
        entityStatus: 'airing',
        now: t0,
      });

      const t1 = new Date('2026-12-27T01:00:00.000Z');
      const res = await cache.markNotModified(
        'https://example.org/ep/1',
        'airing',
        t1,
      );
      expect(res.skippedParsing).toBe(true);
      expect(lastUpdateData).toEqual({
        lastCheckedAt: t1,
        expiresAt: new Date(t1.getTime() + SCRAPE_CACHE_TTL_MS.airing),
      });

      const missing = await cache.markNotModified(
        'https://example.org/ep/missing',
        'airing',
        t1,
      );
      expect(missing).toEqual({ skippedParsing: true, entry: null });

      const savedUpcoming = await cache.saveMetadata({
        url: 'https://example.org/ep/upcoming',
        domain: 'EXAMPLE.ORG',
        entityStatus: 'upcoming',
      });
      expect(savedUpcoming.domain).toBe('example.org');
      expect(savedUpcoming.etag).toBeNull();
      expect(savedUpcoming.lastModified).toBeNull();
      expect(savedUpcoming.contentHash).toBeNull();
      expect(await cache.get('https://example.org/ep/upcoming')).toEqual(
        savedUpcoming,
      );
    });
  });

  describe('Blood egress policy', () => {
    const allowlist = parseHostAllowlist('reviewed.example.org');

    it('blocks metadata, localhost, private IPs, and non-http schemes', () => {
      expect(
        evaluateBloodEgressUrl('http://169.254.169.254/latest/meta-data/', {
          allowlist,
        }).allowed,
      ).toBe(false);
      expect(
        evaluateBloodEgressUrl('http://127.0.0.1:3000/', { allowlist }).allowed,
      ).toBe(false);
      expect(
        evaluateBloodEgressUrl('http://10.0.0.5/', { allowlist }).allowed,
      ).toBe(false);
      expect(
        evaluateBloodEgressUrl('file:///etc/passwd', { allowlist }).allowed,
      ).toBe(false);
      expect(
        evaluateBloodEgressUrl('https://unreviewed.example.org/ep/1', {
          allowlist,
        }).allowed,
      ).toBe(false);
    });

    it('allows reviewed hosts and optional localhost fixture mode', () => {
      expect(
        evaluateBloodEgressUrl('https://reviewed.example.org/ep/1', {
          allowlist,
        }).allowed,
      ).toBe(true);
      expect(
        evaluateBloodEgressUrl('http://127.0.0.1:4100/ep/1', {
          allowlist,
          allowLocalhost: true,
        }).allowed,
      ).toBe(true);
      expect(evaluateBloodEgressUrl('not-a-url', { allowlist }).reason).toBe(
        'invalid_url',
      );
      expect(
        evaluateBloodEgressUrl('http://[::ffff:127.0.0.1]/', { allowlist })
          .allowed,
      ).toBe(false);
      expect(parseHostAllowlist(' a.org , , B.ORG ').has('b.org')).toBe(true);
    });
  });

  describe('PrismaUrlCacheRepository and isFresh', () => {
    it('delegates findUnique, update, and upsert to Prisma client', async () => {
      const entry: ScrapeUrlCacheEntry = {
        url: 'https://example.org/1',
        domain: 'example.org',
        etag: '"1"',
        lastModified: null,
        contentHash: null,
        entityStatus: 'airing',
        lastCheckedAt: new Date(1000),
        expiresAt: new Date(Date.now() + 60_000),
      };
      const prisma = {
        scrapeUrlCache: {
          findUnique: jest.fn().mockResolvedValue(entry),
          update: jest.fn().mockResolvedValue(entry),
          upsert: jest.fn().mockResolvedValue(entry),
        },
      };
      const repo = new PrismaUrlCacheRepository(prisma);
      const cache = new UrlCacheService(repo);
      expect(
        cache.isFresh(await repo.findUnique({ where: { url: entry.url } })),
      ).toBe(true);
      expect(cache.isFresh(null)).toBe(false);
      await repo.update({ where: { url: entry.url }, data: { etag: '"2"' } });
      await repo.upsert({
        where: { url: entry.url },
        create: entry,
        update: entry,
      });
      expect(prisma.scrapeUrlCache.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.scrapeUrlCache.update).toHaveBeenCalledTimes(1);
      expect(prisma.scrapeUrlCache.upsert).toHaveBeenCalledTimes(1);
    });
  });

  describe('hybrid routing and queue configs', () => {
    it('routes HTTP -> Blood -> Chromium only with explicit policy', () => {
      const policy = {
        bloodAllowlist: new Set(['blood.example.org']),
        chromiumPinnedHosts: new Set(['ip-bound.example.org']),
      };
      expect(resolveInitialLayer('default.example.org', policy)).toBe('http');
      expect(resolveInitialLayer('ip-bound.example.org', policy)).toBe(
        'chromium',
      );
      expect(
        resolveNextLayer('http', 'default.example.org', policy, true),
      ).toBeNull();
      expect(resolveNextLayer('http', 'blood.example.org', policy, true)).toBe(
        'blood',
      );
      expect(
        resolveNextLayer('blood', 'ip-bound.example.org', policy, true),
      ).toBe('chromium');
      expect(
        resolveNextLayer('blood', 'default.example.org', policy, true),
      ).toBeNull();
      expect(
        resolveNextLayer('chromium', 'ip-bound.example.org', policy, true),
      ).toBeNull();
      expect(
        resolveNextLayer('http', 'blood.example.org', policy, false),
      ).toBeNull();
    });

    it('exposes approved queue names and concurrencies (12/6/1)', () => {
      const queues = new ScrapeQueueService();
      expect(queues.getAllQueueConfigs()).toEqual([
        {
          layer: 'http',
          name: SCRAPE_QUEUE_NAMES.http,
          concurrency: SCRAPE_QUEUE_CONCURRENCY.http,
        },
        {
          layer: 'blood',
          name: SCRAPE_QUEUE_NAMES.blood,
          concurrency: SCRAPE_QUEUE_CONCURRENCY.blood,
        },
        {
          layer: 'chromium',
          name: SCRAPE_QUEUE_NAMES.chromium,
          concurrency: SCRAPE_QUEUE_CONCURRENCY.chromium,
        },
      ]);
      expect(SCRAPE_QUEUE_CONCURRENCY).toEqual({
        http: 12,
        blood: 6,
        chromium: 1,
      });
    });

    it('formats structured scrape log JSON with all required fields', () => {
      const parsed = JSON.parse(
        formatScrapeLog({
          domain: 'example.org',
          layer: 'http',
          cacheHit: false,
          statusCode: 200,
          wafReason: null,
          durationMs: 42,
          circuitState: 'closed',
        }),
      );
      expect(parsed).toMatchObject({
        domain: 'example.org',
        layer: 'http',
        cacheHit: false,
        statusCode: 200,
        wafReason: null,
        durationMs: 42,
        circuitState: 'closed',
      });
    });
  });
});

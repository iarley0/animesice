import { Test } from '@nestjs/testing';
import { DomainCircuitBreaker, InMemoryCircuitStore } from './circuit-breaker';
import { resolveNextLayer } from './hybrid-router';
import { ScrapeQueueService } from './scrape-queue.service';
import { ScrapeService } from './scrape.service';
import { MeusanimesScrapeSource } from './meusanimes.source';
import { AnimesonlineScrapeSource } from './animesonline.source';
import { BrowserPool } from './browser-pool.service';
import { PrismaService } from '@/prisma/prisma.service';
import { MetricsService } from '@/metrics/metrics.service';
import { HealthMonitor } from '@/watchtower/health-monitor.service';
import {
  UrlCacheService,
  type ScrapeUrlCacheEntry,
  type ScrapeUrlCacheRepository,
} from './url-cache.service';
import { detectWafOrBlock } from './waf-detector';
import * as bloodCdpClient from './blood-cdp-client';

const REDIS_URL = process.env.REDIS_TEST_URL;
if (!REDIS_URL && process.env.REQUIRE_REDIS_TEST === 'true') {
  throw new Error(
    'REDIS_TEST_URL is required when REQUIRE_REDIS_TEST=true (no silent skip for Redis IT).',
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

  it('starts BullMQ workers in ScrapeService.onModuleInit and returns Worker result via enqueueAndWait', async () => {
    const prevRedisUrl = process.env.REDIS_URL;
    process.env.REDIS_URL = REDIS_URL;
    const expected = {
      videos: ['https://cdn.example.invalid/ep1.mp4'],
      iframes: [],
      cloudflare: false,
    };
    const fakeSource = {
      id: 'meusanimes',
      supports: (url: string) => url.includes('meusanimes.test'),
      extract: () => Promise.resolve(expected),
      extractHttp: () => Promise.resolve(expected),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ScrapeService,
        ScrapeQueueService,
        { provide: MeusanimesScrapeSource, useValue: fakeSource },
        {
          provide: AnimesonlineScrapeSource,
          useValue: {
            id: 'animesonline',
            supports: () => false,
            extract: () => Promise.resolve(expected),
          },
        },
        {
          provide: PrismaService,
          useValue: { episode: { findMany: () => Promise.resolve([]) } },
        },
        {
          provide: MetricsService,
          useValue: {
            recordCacheHit: () => undefined,
            recordCacheMiss: () => undefined,
            recordScrape: () => undefined,
            recordExtraction: () => undefined,
            recordExtractionSuccess: () => undefined,
            recordExtractionFailure: () => undefined,
          },
        },
        {
          provide: HealthMonitor,
          useValue: {
            rankedSources: () => Promise.resolve([]),
            recordSuccess: () => Promise.resolve(),
            recordFailure: () => Promise.resolve(),
          },
        },
        { provide: BrowserPool, useValue: {} },
      ],
    }).compile();

    await moduleRef.init();
    const service = moduleRef.get(ScrapeService);
    const queues = moduleRef.get(ScrapeQueueService);
    const waitSpy = jest.spyOn(queues, 'enqueueAndWait');

    try {
      expect(queues.isStarted()).toBe(true);
      const res = await service.scrapeEpisodeVideo(
        'https://meusanimes.test/episodio/1',
        'meusanimes',
        false,
        true,
      );
      expect(waitSpy).toHaveBeenCalledTimes(1);
      expect(res.videos).toEqual(expected.videos);
      expect(res.cloudflare).toBe(false);
    } finally {
      await queues.close();
      await moduleRef.close();
      if (prevRedisUrl === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = prevRedisUrl;
      }
    }
  });

  it('routes Blood-allowlisted host through Blood BullMQ worker with one fetchWithBloodCdp prefetch and no duplicate fetch', async () => {
    const prevEnv = {
      REDIS_URL: process.env.REDIS_URL,
      BLOOD_CDP_URL: process.env.BLOOD_CDP_URL,
      BLOOD_BROWSER_TOKEN: process.env.BLOOD_BROWSER_TOKEN,
      BLOOD_ALLOWED_HOSTS: process.env.BLOOD_ALLOWED_HOSTS,
      BLOOD_ALLOW_LOCALHOST_FIXTURES:
        process.env.BLOOD_ALLOW_LOCALHOST_FIXTURES,
    };
    process.env.REDIS_URL = REDIS_URL;
    process.env.BLOOD_CDP_URL = 'http://127.0.0.1:9222';
    process.env.BLOOD_BROWSER_TOKEN = 'test-runtime-token';
    process.env.BLOOD_ALLOWED_HOSTS = 'blood.example.test';
    process.env.BLOOD_ALLOW_LOCALHOST_FIXTURES = 'false';

    const prefetchedPayload = {
      url: 'https://blood.example.test/episodio/42',
      finalUrl: 'https://blood.example.test/episodio/42',
      status: 200,
      html: '<html><body><video src="https://cdn.example.invalid/ep42.mp4"></video></body></html>',
    };
    const cdpSpy = jest
      .spyOn(bloodCdpClient, 'fetchWithBloodCdp')
      .mockResolvedValue(prefetchedPayload);
    const extractSpy = jest.fn();
    const extractHttpSpy = jest.fn((ctx: { prefetched?: typeof prefetchedPayload }) => {
      if (!ctx.prefetched) {
        throw new Error('Expected Blood worker to pass prefetched HTML');
      }
      return Promise.resolve({
        videos: ['https://cdn.example.invalid/ep42.mp4'],
        iframes: [],
        cloudflare: false,
      });
    });

    const fakeSource = {
      id: 'meusanimes',
      supports: (url: string) => url.includes('blood.example.test'),
      extract: extractSpy,
      extractHttp: extractHttpSpy,
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ScrapeService,
        ScrapeQueueService,
        { provide: MeusanimesScrapeSource, useValue: fakeSource },
        {
          provide: AnimesonlineScrapeSource,
          useValue: {
            id: 'animesonline',
            supports: () => false,
            extract: () =>
              Promise.resolve({ videos: [], iframes: [], cloudflare: false }),
          },
        },
        {
          provide: PrismaService,
          useValue: { episode: { findMany: () => Promise.resolve([]) } },
        },
        {
          provide: MetricsService,
          useValue: {
            recordCacheHit: () => undefined,
            recordCacheMiss: () => undefined,
            recordScrape: () => undefined,
            recordExtraction: () => undefined,
            recordExtractionSuccess: () => undefined,
            recordExtractionFailure: () => undefined,
          },
        },
        {
          provide: HealthMonitor,
          useValue: {
            rankedSources: () => Promise.resolve([]),
            recordSuccess: () => Promise.resolve(),
            recordFailure: () => Promise.resolve(),
          },
        },
        { provide: BrowserPool, useValue: {} },
      ],
    }).compile();

    await moduleRef.init();
    const service = moduleRef.get(ScrapeService);
    const queues = moduleRef.get(ScrapeQueueService);

    try {
      const res = await service.scrapeEpisodeVideo(
        'https://blood.example.test/episodio/42',
        'meusanimes',
        false,
        true,
      );
      expect(cdpSpy).toHaveBeenCalledTimes(1);
      expect(cdpSpy).toHaveBeenCalledWith(
        'https://blood.example.test/episodio/42',
        expect.objectContaining({
          cdpUrl: 'http://127.0.0.1:9222',
          token: 'test-runtime-token',
        }),
      );
      expect(extractHttpSpy).toHaveBeenCalledTimes(1);
      expect(extractHttpSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          episodeUrl: 'https://blood.example.test/episodio/42',
          prefetched: prefetchedPayload,
        }),
      );
      expect(extractSpy).not.toHaveBeenCalled();
      expect(res.videos).toEqual(['https://cdn.example.invalid/ep42.mp4']);
      expect(res.cloudflare).toBe(false);
    } finally {
      cdpSpy.mockRestore();
      await queues.close();
      await moduleRef.close();
      for (const [key, value] of Object.entries(prevEnv)) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  });
});

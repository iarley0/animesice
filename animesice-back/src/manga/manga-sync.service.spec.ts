import { ConflictException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaAutoIngestService } from './auto-ingest/auto-ingest.service';
import { MangaSeedService } from './manga-seed.service';
import { MangaSyncService } from './manga-sync.service';

describe('MangaSyncService', () => {
  let values: Map<string, string>;
  let prisma: {
    siteSetting: { findMany: jest.Mock; upsert: jest.Mock };
    $transaction: jest.Mock;
  };
  let seed: { run: jest.Mock };
  let autoIngest: { run: jest.Mock };
  let service: MangaSyncService;
  let previousOptOut: string | undefined;

  beforeEach(() => {
    previousOptOut = process.env.WT_MANGA_ENABLED;
    delete process.env.WT_MANGA_ENABLED;
    values = new Map();
    prisma = {
      siteSetting: {
        findMany: jest
          .fn()
          .mockImplementation(async () =>
            [...values].map(([key, value]) => ({ key, value })),
          ),
        upsert: jest
          .fn()
          .mockImplementation(async ({ where, update, create }) => {
            values.set(where.key, update.value ?? create.value);
            return {};
          }),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    seed = {
      run: jest
        .fn()
        .mockResolvedValue({ imported: 2, skipped: 3, failures: ['bad'] }),
    };
    autoIngest = {
      run: jest
        .fn()
        .mockResolvedValue({ imported: 0, skipped: 0, failures: [] }),
    };
    service = new MangaSyncService(
      prisma as unknown as PrismaService,
      seed as unknown as MangaSeedService,
      autoIngest as unknown as MangaAutoIngestService,
    );
  });

  afterEach(() => {
    if (previousOptOut === undefined) delete process.env.WT_MANGA_ENABLED;
    else process.env.WT_MANGA_ENABLED = previousOptOut;
  });

  it('returns defaults and parses persisted values, ignoring malformed result and interval', async () => {
    expect(await service.status()).toEqual({
      enabled: true,
      intervalMinutes: 60,
      blockedByEnv: false,
      running: false,
      lastRunAt: null,
      lastResult: null,
    });

    values.set('manga.sync.enabled', 'false');
    values.set('manga.sync.intervalMinutes', '99999');
    values.set('manga.sync.lastRunAt', '2025-01-01T00:00:00.000Z');
    values.set('manga.sync.lastResult', '{broken');
    expect(await service.status()).toMatchObject({
      enabled: false,
      intervalMinutes: 60,
      lastRunAt: '2025-01-01T00:00:00.000Z',
      lastResult: null,
    });

    values.set('manga.sync.intervalMinutes', '15');
    values.set(
      'manga.sync.lastResult',
      '{"imported":1,"skipped":2,"failures":0}',
    );
    expect(await service.status()).toMatchObject({
      intervalMinutes: 15,
      lastResult: { imported: 1, skipped: 2, failures: 0 },
    });
  });

  it('persists enabled and interval settings together and reports the updated state', async () => {
    const result = await service.updateSettings({
      enabled: false,
      intervalMinutes: 90,
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.siteSetting.upsert).toHaveBeenCalledWith({
      where: { key: 'manga.sync.enabled' },
      update: { value: 'false' },
      create: { key: 'manga.sync.enabled', value: 'false' },
    });
    expect(prisma.siteSetting.upsert).toHaveBeenCalledWith({
      where: { key: 'manga.sync.intervalMinutes' },
      update: { value: '90' },
      create: { key: 'manga.sync.intervalMinutes', value: '90' },
    });
    expect(result).toMatchObject({ enabled: false, intervalMinutes: 90 });
  });

  it('runs at boot when enabled and persists summary counts and run timestamp', async () => {
    const result = await service.execute('boot');

    expect(seed.run).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      enabled: true,
      running: false,
      lastResult: { imported: 2, skipped: 3, failures: 1 },
    });
    expect(result.lastRunAt).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(result.lastRunAt!))).toBe(false);
    expect(values.get('manga.sync.lastResult')).toBe(
      JSON.stringify({
        imported: 2,
        skipped: 3,
        failures: 1,
        failureDetails: ['seed: bad'],
        failuresTruncated: false,
      }),
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('parses legacy status and bounds persisted failure details', async () => {
    values.set(
      'manga.sync.lastResult',
      JSON.stringify({
        imported: 0,
        skipped: 0,
        failures: 12,
        failureDetails: Array.from({ length: 12 }, () => 'x'.repeat(300)),
        failuresTruncated: true,
      }),
    );

    const result = (await service.status()).lastResult;

    expect(result?.failureDetails).toHaveLength(10);
    expect(result?.failureDetails?.[0]).toHaveLength(240);
    expect(result?.failures).toBe(12);
    expect(result?.failuresTruncated).toBe(true);
  });

  it('parses valid mangalivre stats from the persisted result and omits malformed ones', async () => {
    values.set(
      'manga.sync.lastResult',
      JSON.stringify({
        imported: 1,
        skipped: 2,
        failures: 0,
        failuresTruncated: false,
        mangalivre: { discovered: 149, imported: 3 },
      }),
    );
    expect((await service.status()).lastResult).toEqual({
      imported: 1,
      skipped: 2,
      failures: 0,
      failuresTruncated: false,
      mangalivre: { discovered: 149, imported: 3 },
    });

    values.set(
      'manga.sync.lastResult',
      JSON.stringify({
        imported: 1,
        skipped: 2,
        failures: 0,
        mangalivre: { discovered: -1, imported: 3 },
      }),
    );
    expect((await service.status()).lastResult).toEqual({
      imported: 1,
      skipped: 2,
      failures: 0,
    });

    values.set(
      'manga.sync.lastResult',
      JSON.stringify({
        imported: 1,
        skipped: 2,
        failures: 0,
        mangalivre: { discovered: '149', imported: 3 },
      }),
    );
    expect((await service.status()).lastResult).toEqual({
      imported: 1,
      skipped: 2,
      failures: 0,
    });
  });

  it('passes mangalivre stats from auto-ingest into the persisted result', async () => {
    autoIngest.run.mockResolvedValueOnce({
      imported: 2,
      skipped: 0,
      failures: [],
      mangalivreDiscovered: 149,
      mangalivreAttempted: 0,
      mangalivrePagesFetched: 0,
      mangalivreImported: 2,
    });

    const result = await service.execute('boot');

    expect(result.lastResult).toEqual({
      imported: 4,
      skipped: 3,
      failures: 1,
      failureDetails: ['seed: bad'],
      failuresTruncated: false,
      mangalivre: {
        discovered: 149,
        attempted: 0,
        pagesFetched: 0,
        imported: 2,
      },
    });
    expect(values.get('manga.sync.lastResult')).toBe(
      JSON.stringify({
        imported: 4,
        skipped: 3,
        failures: 1,
        failureDetails: ['seed: bad'],
        failuresTruncated: false,
        mangalivre: {
          discovered: 149,
          attempted: 0,
          pagesFetched: 0,
          imported: 2,
        },
      }),
    );
  });

  it('merges auto-ingest counts into the persisted result', async () => {
    autoIngest.run.mockResolvedValueOnce({
      imported: 4,
      skipped: 39,
      failures: ['pepper-and-carrot:5:pt-br: boom'],
    });

    const result = await service.execute('boot');

    expect(autoIngest.run).toHaveBeenCalledTimes(1);
    expect(result.lastResult).toEqual({
      imported: 6,
      skipped: 42,
      failures: 2,
      failureDetails: ['seed: bad', 'pepper-and-carrot:5:pt-br: boom'],
      failuresTruncated: false,
    });
  });

  it('respects the tick interval but allows manual execution while disabled', async () => {
    values.set('manga.sync.enabled', 'false');
    values.set('manga.sync.intervalMinutes', '60');
    values.set('manga.sync.lastRunAt', new Date().toISOString());

    await service.execute('tick');
    await service.execute('boot');
    expect(seed.run).not.toHaveBeenCalled();

    const manual = await service.execute('manual');
    expect(seed.run).toHaveBeenCalledTimes(1);
    expect(manual.lastResult).toMatchObject({
      imported: 2,
      skipped: 3,
      failures: 1,
    });
  });

  it('does not apply the persisted interval to a boot sync retry', async () => {
    values.set('manga.sync.intervalMinutes', '1440');
    values.set('manga.sync.lastRunAt', new Date().toISOString());
    values.set(
      'manga.sync.lastResult',
      JSON.stringify({ imported: 0, skipped: 0, failures: 1 }),
    );

    const result = await service.execute('boot');

    expect(seed.run).toHaveBeenCalledTimes(1);
    expect(result.lastResult).toMatchObject({
      imported: 2,
      skipped: 3,
      failures: 1,
    });
  });

  it('blocks all automatic work when the environment opts out and rejects manual work', async () => {
    process.env.WT_MANGA_ENABLED = 'false';

    expect((await service.execute('boot')).blockedByEnv).toBe(true);
    expect((await service.execute('tick')).blockedByEnv).toBe(true);
    expect(seed.run).not.toHaveBeenCalled();
    await expect(service.execute('manual')).rejects.toMatchObject({
      constructor: ConflictException,
      status: 409,
    });
  });

  it('returns 409 for a simultaneous manual run and keeps running until the first finishes', async () => {
    let release:
      | ((value: {
          imported: number;
          skipped: number;
          failures: string[];
        }) => void)
      | undefined;
    seed.run.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const pending = service.execute('manual');
    await Promise.resolve();
    const secondManual = service.execute('manual');
    await expect(secondManual).rejects.toMatchObject({
      constructor: ConflictException,
      status: 409,
    });
    await service.execute('tick');
    expect((await service.status()).running).toBe(true);
    expect(seed.run).toHaveBeenCalledTimes(1);

    release!({ imported: 0, skipped: 0, failures: [] });
    expect((await pending).running).toBe(false);
  });

  it('respects the interval after failure while manual execution bypasses it', async () => {
    values.set('manga.sync.intervalMinutes', '1440');
    seed.run
      .mockRejectedValueOnce(new Error('transient catalog failure'))
      .mockResolvedValueOnce({ imported: 1, skipped: 0, failures: [] });

    const failed = await service.execute('manual');
    expect(failed).toMatchObject({
      running: false,
      intervalMinutes: 1440,
      lastResult: { imported: 0, skipped: 0, failures: 1 },
    });

    const paused = await service.execute('tick');

    expect(seed.run).toHaveBeenCalledTimes(1);
    expect(paused.lastResult).toMatchObject({
      imported: 0,
      skipped: 0,
      failures: 1,
    });
    expect((await service.execute('manual')).lastResult).toMatchObject({
      imported: 1,
      skipped: 0,
      failures: 0,
    });
    expect(seed.run).toHaveBeenCalledTimes(2);
  });

  it('keeps automatic retry paused when disabled, even after a failed run', async () => {
    values.set('manga.sync.intervalMinutes', '1440');
    seed.run.mockRejectedValueOnce(new Error('transient catalog failure'));
    await service.execute('manual');
    values.set('manga.sync.enabled', 'false');

    const paused = await service.execute('tick');

    expect(seed.run).toHaveBeenCalledTimes(1);
    expect(paused).toMatchObject({
      enabled: false,
      running: false,
      lastResult: { imported: 0, skipped: 0, failures: 1 },
    });
  });

  it('records a failed seed run and always clears the running state', async () => {
    seed.run.mockRejectedValueOnce(new Error('catalog failed'));

    const result = await service.execute('manual');

    expect(result).toMatchObject({
      running: false,
      lastResult: {
        imported: 0,
        skipped: 0,
        failures: 1,
        failureDetails: ['seed: catalog failed'],
      },
    });
    expect(values.get('manga.sync.lastResult')).toBe(
      JSON.stringify({
        imported: 0,
        skipped: 0,
        failures: 1,
        failureDetails: ['seed: catalog failed'],
      }),
    );
  });
});

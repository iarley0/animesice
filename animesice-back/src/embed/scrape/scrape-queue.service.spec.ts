import { ScrapeQueueService } from './scrape-queue.service';

describe('ScrapeQueueService lifecycle guards', () => {
  it('returns configured queues and throws when enqueueing before start', async () => {
    const service = new ScrapeQueueService();
    expect(service.isStarted()).toBe(false);
    expect(service.getQueueConfig('http')).toEqual({
      name: 'scrape-http',
      concurrency: 12,
    });
    expect(service.getQueueConfig('blood')).toEqual({
      name: 'scrape-blood',
      concurrency: 6,
    });
    expect(service.getQueueConfig('chromium')).toEqual({
      name: 'scrape-chromium',
      concurrency: 1,
    });
    expect(service.getAllQueueConfigs()).toHaveLength(3);

    await expect(
      service.enqueue({
        url: 'https://example.org/1',
        domain: 'example.org',
        layer: 'http',
      }),
    ).rejects.toThrow('not started');

    await expect(
      service.enqueueAndWait({
        url: 'https://example.org/1',
        domain: 'example.org',
        layer: 'http',
      }),
    ).rejects.toThrow('not started');

    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });
});

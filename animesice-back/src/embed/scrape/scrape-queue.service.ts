import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue, QueueEvents, Worker, type Job, type Processor } from 'bullmq';
import Redis from 'ioredis';
import {
  SCRAPE_QUEUE_CONCURRENCY,
  SCRAPE_QUEUE_NAMES,
  type ScrapeLayer,
} from './hybrid-router';

export interface ScrapeJobPayload {
  url: string;
  domain: string;
  layer: ScrapeLayer;
  sourceId?: string;
  audio?: string;
  entityStatus?: 'airing' | 'upcoming' | 'finished';
}

export interface ScrapeQueueAdapter {
  enqueue(job: ScrapeJobPayload): Promise<{ id: string; queue: string }>;
  close(): Promise<void>;
}

/**
 * Real BullMQ/Redis queue & worker lifecycle service for hybrid scraping.
 *
 * Manages EXACTLY 3 queues:
 * - scrape:http (concurrency 12)
 * - scrape:blood (concurrency 6)
 * - scrape:chromium (concurrency 1)
 *
 * The existing PostgreSQL-backed Watchtower queue is untouched.
 */
@Injectable()
export class ScrapeQueueService implements OnModuleDestroy {
  private readonly configs = new Map<
    ScrapeLayer,
    { name: string; concurrency: number }
  >();
  private connection: Redis | null = null;
  private readonly extraConnections: Redis[] = [];
  private readonly queues = new Map<ScrapeLayer, Queue<ScrapeJobPayload>>();
  private readonly queueEvents = new Map<ScrapeLayer, QueueEvents>();
  private readonly workers = new Map<ScrapeLayer, Worker<ScrapeJobPayload>>();

  constructor() {
    for (const layer of ['http', 'blood', 'chromium'] as ScrapeLayer[]) {
      this.configs.set(layer, {
        name: SCRAPE_QUEUE_NAMES[layer],
        concurrency: SCRAPE_QUEUE_CONCURRENCY[layer],
      });
    }
  }

  isStarted(): boolean {
    return this.connection !== null;
  }

  getQueueConfig(layer: ScrapeLayer): { name: string; concurrency: number } {
    return (
      this.configs.get(layer) ?? {
        name: SCRAPE_QUEUE_NAMES.http,
        concurrency: SCRAPE_QUEUE_CONCURRENCY.http,
      }
    );
  }

  getAllQueueConfigs(): Array<{
    layer: ScrapeLayer;
    name: string;
    concurrency: number;
  }> {
    return (['http', 'blood', 'chromium'] as ScrapeLayer[]).map((layer) => ({
      layer,
      name: SCRAPE_QUEUE_NAMES[layer],
      concurrency: SCRAPE_QUEUE_CONCURRENCY[layer],
    }));
  }

  /**
   * Initializes BullMQ Queue + Worker instances against the provided Redis URL.
   * Safe to call multiple times (idempotent).
   */
  start(
    redisUrl: string,
    processor:
      | Processor<ScrapeJobPayload, unknown, string>
      | Partial<
          Record<ScrapeLayer, Processor<ScrapeJobPayload, unknown, string>>
        >,
  ): void {
    if (this.connection) return;
    this.connection = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });

    for (const layer of ['http', 'blood', 'chromium'] as ScrapeLayer[]) {
      const name = SCRAPE_QUEUE_NAMES[layer];
      const concurrency = SCRAPE_QUEUE_CONCURRENCY[layer];
      const layerProcessor =
        typeof processor === 'function' ? processor : processor[layer];
      if (!layerProcessor) {
        throw new Error(`Missing BullMQ processor for layer "${layer}"`);
      }

      const eventsConn = new Redis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      });
      const workerConn = new Redis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      });
      this.extraConnections.push(eventsConn, workerConn);

      const queue = new Queue<ScrapeJobPayload>(name, {
        connection: this.connection,
      });
      const events = new QueueEvents(name, {
        connection: eventsConn,
      });
      const worker = new Worker<ScrapeJobPayload>(name, layerProcessor, {
        connection: workerConn,
        concurrency,
      });

      this.queues.set(layer, queue);
      this.queueEvents.set(layer, events);
      this.workers.set(layer, worker);
    }
  }

  async enqueueAndWait<T = unknown>(
    job: ScrapeJobPayload,
    timeoutMs = 45_000,
  ): Promise<T> {
    const queue = this.queues.get(job.layer);
    const events = this.queueEvents.get(job.layer);
    if (!queue || !events) {
      throw new Error(
        `ScrapeQueueService not started for layer "${job.layer}"`,
      );
    }
    const added: Job<ScrapeJobPayload> = await queue.add('scrape', job, {
      removeOnComplete: 100,
      removeOnFail: 100,
    });
    return (await added.waitUntilFinished(events, timeoutMs)) as T;
  }

  async enqueue(job: ScrapeJobPayload): Promise<{ id: string; queue: string }> {
    const queue = this.queues.get(job.layer);
    const name = SCRAPE_QUEUE_NAMES[job.layer];
    if (!queue) {
      throw new Error(
        `ScrapeQueueService not started for layer "${job.layer}"`,
      );
    }
    const added: Job<ScrapeJobPayload> = await queue.add('scrape', job, {
      removeOnComplete: 100,
      removeOnFail: 100,
    });
    return { id: String(added.id ?? ''), queue: name };
  }

  async close(): Promise<void> {
    for (const worker of this.workers.values()) {
      await worker.close();
    }
    this.workers.clear();

    for (const events of this.queueEvents.values()) {
      await events.close();
    }
    this.queueEvents.clear();

    for (const queue of this.queues.values()) {
      await queue.close();
    }
    this.queues.clear();

    for (const extra of this.extraConnections) {
      await extra.quit().catch(() => undefined);
    }
    this.extraConnections.length = 0;

    if (this.connection) {
      await this.connection.quit();
      this.connection = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }
}

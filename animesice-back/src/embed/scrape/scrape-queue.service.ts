import { Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  SCRAPE_QUEUE_CONCURRENCY,
  SCRAPE_QUEUE_NAMES,
  type ScrapeLayer,
} from './hybrid-router';

export interface ScrapeJobPayload {
  url: string;
  domain: string;
  layer: ScrapeLayer;
  entityStatus?: 'airing' | 'upcoming' | 'finished';
}

export interface ScrapeQueueAdapter {
  enqueue(job: ScrapeJobPayload): Promise<{ id: string; queue: string }>;
  close(): Promise<void>;
}

/**
 * Serviço de filas BullMQ/Redis para scraping híbrido.
 *
 * Mantém EXATAMENTE 3 filas:
 * - scrape:http (concurrency 12)
 * - scrape:blood (concurrency 6)
 * - scrape:chromium (concurrency 1)
 *
 * A fila PostgreSQL existente do Watchtower NÃO é migrada nem alterada.
 */
@Injectable()
export class ScrapeQueueService implements OnModuleDestroy {
  private readonly queues = new Map<
    ScrapeLayer,
    { name: string; concurrency: number }
  >();

  constructor() {
    for (const layer of ['http', 'blood', 'chromium'] as ScrapeLayer[]) {
      this.queues.set(layer, {
        name: SCRAPE_QUEUE_NAMES[layer],
        concurrency: SCRAPE_QUEUE_CONCURRENCY[layer],
      });
    }
  }

  getQueueConfig(layer: ScrapeLayer): { name: string; concurrency: number } {
    return (
      this.queues.get(layer) ?? {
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

  async onModuleDestroy(): Promise<void> {
    // Conexões Redis/BullMQ externas gerenciadas pelo worker dedicado quando REDIS_URL estiver ativo.
  }
}

import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';

export type ScrapeEntityStatus = 'airing' | 'upcoming' | 'finished';

/** TTLs aprovados pelo owner (item 34). */
export const SCRAPE_CACHE_TTL_MS: Record<ScrapeEntityStatus, number> = {
  airing: 45 * 60 * 1000, // 45m
  upcoming: 24 * 60 * 60 * 1000, // 24h
  finished: 14 * 24 * 60 * 60 * 1000, // 14d
};

export interface ScrapeUrlCacheEntry {
  url: string;
  domain: string;
  etag: string | null;
  lastModified: string | null;
  contentHash: string | null;
  entityStatus: ScrapeEntityStatus;
  lastCheckedAt: Date;
  expiresAt: Date;
}

export interface ScrapeUrlCacheRepository {
  findUnique(args: {
    where: { url: string };
  }): Promise<ScrapeUrlCacheEntry | null>;
  update(args: {
    where: { url: string };
    data: Partial<ScrapeUrlCacheEntry>;
  }): Promise<ScrapeUrlCacheEntry>;
  upsert(args: {
    where: { url: string };
    create: ScrapeUrlCacheEntry;
    update: Partial<ScrapeUrlCacheEntry>;
  }): Promise<ScrapeUrlCacheEntry>;
}

/**
 * Real Prisma adapter for `ScrapeUrlCache` table.
 * Accepts any PrismaService-like delegate exposing `scrapeUrlCache`.
 */
export interface PrismaScrapeUrlCacheClient {
  scrapeUrlCache: {
    findUnique(args: {
      where: { url: string };
    }): Promise<ScrapeUrlCacheEntry | null>;
    update(args: {
      where: { url: string };
      data: Partial<ScrapeUrlCacheEntry>;
    }): Promise<ScrapeUrlCacheEntry>;
    upsert(args: {
      where: { url: string };
      create: ScrapeUrlCacheEntry;
      update: Partial<ScrapeUrlCacheEntry>;
    }): Promise<ScrapeUrlCacheEntry>;
  };
}

export class PrismaUrlCacheRepository implements ScrapeUrlCacheRepository {
  constructor(private readonly prisma: PrismaScrapeUrlCacheClient) {}

  findUnique(args: {
    where: { url: string };
  }): Promise<ScrapeUrlCacheEntry | null> {
    return this.prisma.scrapeUrlCache.findUnique(args);
  }

  update(args: {
    where: { url: string };
    data: Partial<ScrapeUrlCacheEntry>;
  }): Promise<ScrapeUrlCacheEntry> {
    return this.prisma.scrapeUrlCache.update(args);
  }

  upsert(args: {
    where: { url: string };
    create: ScrapeUrlCacheEntry;
    update: Partial<ScrapeUrlCacheEntry>;
  }): Promise<ScrapeUrlCacheEntry> {
    return this.prisma.scrapeUrlCache.upsert(args);
  }
}

export function computeExpiresAt(
  entityStatus: ScrapeEntityStatus,
  now = new Date(),
): Date {
  return new Date(now.getTime() + SCRAPE_CACHE_TTL_MS[entityStatus]);
}

export function computeContentHash(body: string | Buffer): string {
  return createHash('sha256').update(body).digest('hex');
}

export interface NotModifiedResult {
  skippedParsing: true;
  entry: ScrapeUrlCacheEntry;
}

@Injectable()
export class UrlCacheService {
  constructor(private readonly repo: ScrapeUrlCacheRepository) {}

  async get(url: string): Promise<ScrapeUrlCacheEntry | null> {
    return this.repo.findUnique({ where: { url } });
  }

  isFresh(entry: ScrapeUrlCacheEntry | null, now = new Date()): boolean {
    if (!entry) return false;
    return entry.expiresAt.getTime() > now.getTime();
  }

  /**
   * 304 Not Modified: atualiza SOMENTE lastCheckedAt e expiresAt,
   * pulando parsing e gravação de conteúdo.
   * Se não houver registro prévio, retorna `entry: null` sem falhar (P2025).
   */
  async markNotModified(
    url: string,
    entityStatus: ScrapeEntityStatus,
    now = new Date(),
  ): Promise<
    Omit<NotModifiedResult, 'entry'> & { entry: ScrapeUrlCacheEntry | null }
  > {
    const existing = await this.repo.findUnique({ where: { url } });
    if (!existing) {
      return { skippedParsing: true, entry: null };
    }
    const expiresAt = computeExpiresAt(entityStatus, now);
    const entry = await this.repo.update({
      where: { url },
      data: {
        lastCheckedAt: now,
        expiresAt,
      },
    });
    return { skippedParsing: true, entry };
  }

  async saveMetadata(input: {
    url: string;
    domain: string;
    etag?: string | null;
    lastModified?: string | null;
    contentHash?: string | null;
    entityStatus: ScrapeEntityStatus;
    now?: Date;
  }): Promise<ScrapeUrlCacheEntry> {
    const now = input.now ?? new Date();
    const expiresAt = computeExpiresAt(input.entityStatus, now);
    const data: ScrapeUrlCacheEntry = {
      url: input.url,
      domain: input.domain.toLowerCase(),
      etag: input.etag ?? null,
      lastModified: input.lastModified ?? null,
      contentHash: input.contentHash ?? null,
      entityStatus: input.entityStatus,
      lastCheckedAt: now,
      expiresAt,
    };
    return this.repo.upsert({
      where: { url: input.url },
      create: data,
      update: {
        domain: data.domain,
        etag: data.etag,
        lastModified: data.lastModified,
        contentHash: data.contentHash,
        entityStatus: data.entityStatus,
        lastCheckedAt: now,
        expiresAt,
      },
    });
  }
}

#!/usr/bin/env ts-node
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { MangaImageStore } from '../src/manga/manga-image-store.service';

interface Options {
  dry: boolean;
  nullBytes: boolean;
  batchSize: number;
  limit: number;
}

function parseOptions(): Options {
  const args = process.argv.slice(2);
  const valueOf = (flag: string): number => {
    const index = args.indexOf(flag);
    return index >= 0 ? Number(args[index + 1]) || 0 : 0;
  };
  const batchSize = valueOf('--batch-size') || 100;
  return {
    dry: args.includes('--dry'),
    nullBytes: args.includes('--null-bytes'),
    batchSize,
    limit: valueOf('--limit'),
  };
}

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL ausente.');
  return new PrismaClient({
    adapter: new PrismaPg(new Pool({ connectionString: url })),
  });
}

async function main(): Promise<void> {
  const options = parseOptions();
  const prisma = createPrisma();
  const store = new MangaImageStore();

  if (!options.dry && !store.isEnabled()) {
    throw new Error(
      'MANGA_OBJECT_STORAGE_* não configurado; use --dry para simular.',
    );
  }

  const stats = { processed: 0, uploaded: 0, skipped: 0, failed: 0 };
  console.log(
    `[manga-page-bytes] modo=${options.nullBytes ? 'null-bytes' : 'upload'} dry=${options.dry} batch=${options.batchSize}`,
  );

  try {
    while (true) {
      if (options.limit > 0 && stats.processed >= options.limit) break;

      const take = Math.min(
        options.batchSize,
        options.limit > 0 ? options.limit - stats.processed : options.batchSize,
      );
      const rows = await prisma.mangaPage.findMany({
        where: options.nullBytes
          ? { storageKey: { not: null }, bytes: { not: null } }
          : { storageKey: null, bytes: { not: null } },
        select: {
          id: true,
          hash: true,
          mime: true,
          bytes: true,
          size: true,
          storageKey: true,
        },
        orderBy: { id: 'asc' },
        take,
      });
      if (!rows.length) break;

      for (const row of rows) {
        stats.processed += 1;
        const buffer = Buffer.from(row.bytes ?? new Uint8Array());
        const hash = createHash('sha256').update(buffer).digest('hex');
        if (hash !== row.hash) {
          stats.failed += 1;
          console.warn(`[manga-page-bytes] hash divergente em ${row.id}`);
          continue;
        }

        if (options.dry) {
          console.log(
            `[manga-page-bytes] ${row.id} ${buffer.length} bytes -> ${store.objectKeyForHash(row.hash)}`,
          );
          continue;
        }

        if (options.nullBytes) {
          const key = row.storageKey ?? store.objectKeyForHash(row.hash);
          const remote = await store.get(key);
          const remoteHash = createHash('sha256').update(remote).digest('hex');
          if (remoteHash !== row.hash || remote.length !== buffer.length) {
            stats.failed += 1;
            console.warn(`[manga-page-bytes] objeto divergente em ${row.id}`);
            continue;
          }
          await prisma.mangaPage.update({
            where: { id: row.id },
            data: { bytes: null },
          });
        } else {
          const key = store.objectKeyForHash(row.hash);
          await store.put(key, buffer, row.mime);
          await prisma.mangaPage.update({
            where: { id: row.id },
            data: { storageKey: key, size: row.size ?? buffer.length },
          });
          stats.uploaded += 1;
        }
      }
      console.log(`[manga-page-bytes] progresso: ${stats.processed}`);
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(JSON.stringify(stats));
  if (stats.failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(
    `[manga-page-bytes] ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});

import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import sharp from 'sharp';
import { MangaStatus } from '@prisma/client';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaModule } from '@/manga/manga.module';
import { MangaSeedService } from '@/manga/manga-seed.service';
import { MangaSyncService } from '@/manga/manga-sync.service';
import { WatchtowerScheduler } from '@/watchtower/watchtower.scheduler';
import { JobsService } from '@/watchtower/jobs.service';
import { WorkerService } from '@/watchtower/worker.service';
import { RepairWorker } from '@/watchtower/repair-worker.service';
import { HealthMonitor } from '@/watchtower/health-monitor.service';
import { CatalogScanner } from '@/watchtower/catalog-scanner.service';
import { AnimeCoverRepair } from '@/watchtower/anime-cover-repair.service';
import {
  createTestUser,
  getHttpServer,
  getPrismaService,
} from '@test/setup/e2e.setup';
import { Role } from '@prisma/client';

interface ManifestEntryInput {
  manga: string;
  chapter: string;
  chapterNumber: number;
  title: string;
  language: string;
  page: number;
  file: string;
  bytes: number;
  sha256: string;
  expectedPages?: number;
  mangaMetadata?: Record<string, unknown>;
  chapterMetadata?: Record<string, unknown>;
}

async function createWebpBuffer(
  r: number,
  g: number,
  b: number,
): Promise<Buffer> {
  return sharp({
    create: { width: 16, height: 16, channels: 3, background: { r, g, b } },
  })
    .webp({ quality: 80 })
    .toBuffer();
}

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function makeMangaMetadata(slug: string, title: string) {
  return {
    slug,
    title,
    alternativeTitles: [`${title} Alt`],
    synopsis: `Sinopse QA ${slug}`,
    author: 'Autor QA',
    artist: 'Artista QA',
    genres: ['Ação'],
    languages: ['pt-BR'],
    status: MangaStatus.ONGOING,
  };
}

function makeChapterMetadata(
  number: number,
  title: string,
  language = 'pt-BR',
) {
  return {
    number,
    title,
    language,
  };
}

describe('MangaSeedService & Watchtower manga sync (e2e)', () => {
  const prisma = () => getPrismaService();
  const runId = Date.now().toString(36);
  const builtInSlugs = [
    'tagosaku-to-mokube-no-tokyo-kenbutsu',
    'pepper-and-carrot',
  ];
  const createdSlugs: string[] = [...builtInSlugs];
  const tempDirs: string[] = [];

  const origEnv = {
    MANGA_CATALOG_DIR: process.env.MANGA_CATALOG_DIR,
    WATCHTOWER_ENABLED: process.env.WATCHTOWER_ENABLED,
    WT_MANGA_ENABLED: process.env.WT_MANGA_ENABLED,
    WT_REPAIR_ENABLED: process.env.WT_REPAIR_ENABLED,
    WT_BACKFILL_ENABLED: process.env.WT_BACKFILL_ENABLED,
    WT_SCHEDULE_SYNC_ENABLED: process.env.WT_SCHEDULE_SYNC_ENABLED,
    MANGA_AUTOINGEST_ENABLED: process.env.MANGA_AUTOINGEST_ENABLED,
    WT_RUST_WORKER: process.env.WT_RUST_WORKER,
    NODE_ENV: process.env.NODE_ENV,
  };

  let seedService: MangaSeedService;

  async function makeCatalogDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'qa-manga-catalog-'));
    tempDirs.push(dir);
    return dir;
  }

  async function writeManifest(dir: string, entries: ManifestEntryInput[]) {
    await writeFile(
      join(dir, 'manifest.json'),
      JSON.stringify({ version: 1, entries }, null, 2),
      'utf8',
    );
  }

  async function clearBuiltInCatalog(): Promise<void> {
    await prisma().mangaPage.deleteMany({
      where: { chapter: { manga: { slug: { in: builtInSlugs } } } },
    });
    await prisma().mangaChapter.deleteMany({
      where: { manga: { slug: { in: builtInSlugs } } },
    });
    await prisma().manga.deleteMany({
      where: { slug: { in: builtInSlugs } },
    });
  }

  async function createIsolatedWatchtower() {
    const mocks = {
      jobs: {
        claimBatch: jest.fn(async () => []),
        reapStale: jest.fn(async () => 0),
        enqueue: jest.fn(async () => undefined),
      },
      worker: { process: jest.fn(async () => undefined) },
      repair: {
        sweep: jest.fn(async () => 0),
        backfillSources: jest.fn(async () => 0),
      },
      health: { reviveOne: jest.fn(async () => null) },
      catalog: {
        scanAll: jest.fn(async () => ({ scanned: 0, enqueued: 0 })),
      },
      coverRepair: { sweep: jest.fn(async () => 0) },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot(), PrismaModule, MangaModule],
      providers: [
        WatchtowerScheduler,
        { provide: JobsService, useValue: mocks.jobs },
        { provide: WorkerService, useValue: mocks.worker },
        { provide: RepairWorker, useValue: mocks.repair },
        { provide: HealthMonitor, useValue: mocks.health },
        { provide: CatalogScanner, useValue: mocks.catalog },
        { provide: AnimeCoverRepair, useValue: mocks.coverRepair },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma())
      .compile();

    const app = moduleRef.createNestApplication();
    await app.init();
    return { app, moduleRef, mocks };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, MangaModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma())
      .compile();

    seedService = moduleRef.get(MangaSeedService);
  });

  afterEach(() => {
    for (const [key, val] of Object.entries(origEnv)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  });

  afterAll(async () => {
    if (createdSlugs.length > 0) {
      await prisma().manga.deleteMany({
        where: { slug: { in: createdSlugs } },
      });
    }
    for (const dir of tempDirs) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('imports a local MANGA_CATALOG_DIR idempotently across 2 runs and preserves multi-page metadata', async () => {
    const slug = `qa-seed-idem-${runId}`;
    createdSlugs.push(slug);
    const dir = await makeCatalogDir();
    await mkdir(join(dir, 'assets'), { recursive: true });

    const p1 = await createWebpBuffer(10, 80, 160);
    const p2 = await createWebpBuffer(30, 120, 200);
    await writeFile(join(dir, 'assets/01.webp'), p1);
    await writeFile(join(dir, 'assets/02.webp'), p2);

    const mangaMeta = makeMangaMetadata(slug, `Seed Idem ${runId}`);
    const chapterMeta = makeChapterMetadata(1, 'Capítulo 1');

    await writeManifest(dir, [
      {
        manga: slug,
        chapter: 'Capítulo 1',
        chapterNumber: 1,
        title: 'Capítulo 1',
        language: 'pt-BR',
        page: 1,
        file: 'assets/01.webp',
        bytes: p1.length,
        sha256: sha256Hex(p1),
        expectedPages: 2,
        mangaMetadata: { ...mangaMeta },
        chapterMetadata: { ...chapterMeta },
      },
      {
        manga: slug,
        chapter: 'Capítulo 1',
        chapterNumber: 1,
        title: 'Capítulo 1',
        language: 'pt-BR',
        page: 2,
        file: 'assets/02.webp',
        bytes: p2.length,
        sha256: sha256Hex(p2),
        expectedPages: 2,
        mangaMetadata: { ...mangaMeta },
        chapterMetadata: { ...chapterMeta },
      },
    ]);

    process.env.MANGA_CATALOG_DIR = dir;
    const first = await seedService.run();
    expect(first.failures).toEqual([]);
    expect(first.imported).toBeGreaterThanOrEqual(1);

    const second = await seedService.run();
    expect(second.failures).toEqual([]);
    expect(second.imported).toBe(0);
    expect(second.skipped).toBeGreaterThanOrEqual(1);

    const manga = await prisma().manga.findUnique({
      where: { slug },
      include: { chapters: { include: { pages: true } } },
    });
    expect(manga).toBeTruthy();
    expect(manga!.chapters).toHaveLength(1);
    expect(manga!.chapters[0]!.pages).toHaveLength(2);
  });

  it('handles concurrent seed executions safely without duplicate errors', async () => {
    const slug = `qa-seed-conc-${runId}`;
    createdSlugs.push(slug);
    const dir = await makeCatalogDir();
    await mkdir(join(dir, 'assets'), { recursive: true });

    const p1 = await createWebpBuffer(90, 40, 140);
    await writeFile(join(dir, 'assets/01.webp'), p1);

    await writeManifest(dir, [
      {
        manga: slug,
        chapter: 'Capítulo 1',
        chapterNumber: 1,
        title: 'Capítulo 1',
        language: 'pt-BR',
        page: 1,
        file: 'assets/01.webp',
        bytes: p1.length,
        sha256: sha256Hex(p1),
        mangaMetadata: makeMangaMetadata(slug, `Concurrent ${runId}`),
        chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
      },
    ]);

    process.env.MANGA_CATALOG_DIR = dir;
    const [r1, r2] = await Promise.all([seedService.run(), seedService.run()]);

    expect(r1.failures).toEqual([]);
    expect(r2.failures).toEqual([]);
    expect(r1.imported + r2.imported).toBeGreaterThanOrEqual(1);

    const chapters = await prisma().mangaChapter.findMany({
      where: { manga: { slug } },
    });
    expect(chapters).toHaveLength(1);
  });

  it('does not reactivate disabled manga/chapters or overwrite curated metadata, and imports new chapters only', async () => {
    const slug = `qa-seed-curated-${runId}`;
    createdSlugs.push(slug);
    const dir = await makeCatalogDir();
    await mkdir(join(dir, 'assets'), { recursive: true });

    const p1 = await createWebpBuffer(40, 180, 90);
    await writeFile(join(dir, 'assets/01.webp'), p1);

    await writeManifest(dir, [
      {
        manga: slug,
        chapter: 'Capítulo 1',
        chapterNumber: 1,
        title: 'Capítulo 1',
        language: 'pt-BR',
        page: 1,
        file: 'assets/01.webp',
        bytes: p1.length,
        sha256: sha256Hex(p1),
        mangaMetadata: makeMangaMetadata(slug, 'Original Title'),
        chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
      },
    ]);

    process.env.MANGA_CATALOG_DIR = dir;
    const initial = await seedService.run();
    expect(initial.failures).toEqual([]);

    // Curator edits title/synopsis and disables chapter 1 + manga
    await prisma().mangaChapter.update({
      where: { id: `${slug}:1:pt-br` },
      data: { enabled: false, title: 'Curated Chapter 1' },
    });
    await prisma().manga.update({
      where: { slug },
      data: {
        enabled: false,
        title: 'Curated Title',
        synopsis: 'Curated Synopsis',
      },
    });

    const afterCurated = await seedService.run();
    expect(afterCurated.failures).toEqual([]);
    expect(afterCurated.imported).toBe(0);

    const mangaAfter = await prisma().manga.findUniqueOrThrow({
      where: { slug },
      include: { chapters: true },
    });
    expect(mangaAfter.enabled).toBe(false);
    expect(mangaAfter.title).toBe('Curated Title');
    expect(mangaAfter.synopsis).toBe('Curated Synopsis');
    expect(mangaAfter.chapters[0]!.enabled).toBe(false);
    expect(mangaAfter.chapters[0]!.title).toBe('Curated Chapter 1');

    // Re-enable manga and add an additional chapter package (Chapter 2)
    await prisma().manga.update({
      where: { slug },
      data: { enabled: true },
    });
    const p2 = await createWebpBuffer(200, 140, 50);
    await writeFile(join(dir, 'assets/02.webp'), p2);

    await writeManifest(dir, [
      {
        manga: slug,
        chapter: 'Capítulo 1',
        chapterNumber: 1,
        title: 'Capítulo 1',
        language: 'pt-BR',
        page: 1,
        file: 'assets/01.webp',
        bytes: p1.length,
        sha256: sha256Hex(p1),
        mangaMetadata: makeMangaMetadata(slug, 'Original Title'),
        chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
      },
      {
        manga: slug,
        chapter: 'Capítulo 2',
        chapterNumber: 2,
        title: 'Capítulo 2',
        language: 'pt-BR',
        page: 1,
        file: 'assets/02.webp',
        bytes: p2.length,
        sha256: sha256Hex(p2),
        mangaMetadata: makeMangaMetadata(slug, 'Original Title'),
        chapterMetadata: makeChapterMetadata(2, 'Capítulo 2'),
      },
    ]);

    const addSummary = await seedService.run();
    expect(addSummary.failures).toEqual([]);
    expect(addSummary.imported).toBe(1);

    const ch1 = await prisma().mangaChapter.findUniqueOrThrow({
      where: { id: `${slug}:1:pt-br` },
    });
    const ch2 = await prisma().mangaChapter.findUniqueOrThrow({
      where: { id: `${slug}:2:pt-br` },
    });
    expect(ch1.enabled).toBe(false);
    expect(ch2.enabled).toBe(true);
  });

  it('fails safely on invalid hash, wrong size, non-WEBP, path traversal, and symlink escape', async () => {
    const slug = `qa-seed-bad-${runId}`;
    createdSlugs.push(slug);
    const dir = await makeCatalogDir();
    const outsideDir = await makeCatalogDir();
    await mkdir(join(dir, 'assets'), { recursive: true });

    const validWebp = await createWebpBuffer(120, 120, 120);
    const pngBytes = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    await writeFile(join(dir, 'assets/bad-hash.webp'), validWebp);
    await writeFile(join(dir, 'assets/not-webp.webp'), pngBytes);
    await writeFile(join(outsideDir, 'secret.webp'), validWebp);
    await symlink(
      join(outsideDir, 'secret.webp'),
      join(dir, 'assets/sym-escape.webp'),
    );

    await writeManifest(dir, [
      {
        manga: slug,
        chapter: 'Bad Hash',
        chapterNumber: 1,
        title: 'Bad Hash',
        language: 'pt-BR',
        page: 1,
        file: 'assets/bad-hash.webp',
        bytes: validWebp.length,
        sha256: '0'.repeat(64),
        mangaMetadata: makeMangaMetadata(slug, 'Bad'),
        chapterMetadata: makeChapterMetadata(1, 'Bad Hash'),
      },
      {
        manga: slug,
        chapter: 'Bad Size',
        chapterNumber: 2,
        title: 'Bad Size',
        language: 'pt-BR',
        page: 1,
        file: 'assets/bad-hash.webp',
        bytes: validWebp.length + 1,
        sha256: sha256Hex(validWebp),
        mangaMetadata: makeMangaMetadata(slug, 'Bad'),
        chapterMetadata: makeChapterMetadata(2, 'Bad Size'),
      },
      {
        manga: slug,
        chapter: 'Non WebP',
        chapterNumber: 3,
        title: 'Non WebP',
        language: 'pt-BR',
        page: 1,
        file: 'assets/not-webp.webp',
        bytes: pngBytes.length,
        sha256: sha256Hex(pngBytes),
        mangaMetadata: makeMangaMetadata(slug, 'Bad'),
        chapterMetadata: makeChapterMetadata(3, 'Non WebP'),
      },
      {
        manga: slug,
        chapter: 'Traversal',
        chapterNumber: 4,
        title: 'Traversal',
        language: 'pt-BR',
        page: 1,
        file: `../${outsideDir.split('/').pop()}/secret.webp`,
        bytes: validWebp.length,
        sha256: sha256Hex(validWebp),
        mangaMetadata: makeMangaMetadata(slug, 'Bad'),
        chapterMetadata: makeChapterMetadata(4, 'Traversal'),
      },
      {
        manga: slug,
        chapter: 'Symlink Escape',
        chapterNumber: 5,
        title: 'Symlink Escape',
        language: 'pt-BR',
        page: 1,
        file: 'assets/sym-escape.webp',
        bytes: validWebp.length,
        sha256: sha256Hex(validWebp),
        mangaMetadata: makeMangaMetadata(slug, 'Bad'),
        chapterMetadata: makeChapterMetadata(5, 'Symlink Escape'),
      },
    ]);

    process.env.MANGA_CATALOG_DIR = dir;
    const summary = await seedService.run();
    expect(
      summary.failures.filter((f) => f.startsWith(`${slug}/`)),
    ).toHaveLength(5);

    const chapters = await prisma().mangaChapter.findMany({
      where: { manga: { slug } },
    });
    expect(chapters).toHaveLength(0);

    // Symlinked manifest.json escaping MANGA_CATALOG_DIR must also reject
    const escapeManifestDir = await makeCatalogDir();
    await writeFile(
      join(outsideDir, 'outside-manifest.json'),
      JSON.stringify({ version: 1, entries: [] }),
    );
    await symlink(
      join(outsideDir, 'outside-manifest.json'),
      join(escapeManifestDir, 'manifest.json'),
    );
    process.env.MANGA_CATALOG_DIR = escapeManifestDir;
    const symlinkManifestResult = await seedService.run();
    expect(symlinkManifestResult.failures).toContain(
      'Catálogo opcional inválido ou indisponível.',
    );
  });

  describe('Watchtower isolated boot, production default-on, cron, logs, and opt-out', () => {
    it('auto-seeds built-in and additional catalog in NODE_ENV=production even with WATCHTOWER_ENABLED absent/false and restarts without duplicating', async () => {
      await clearBuiltInCatalog();
      delete process.env.MANGA_CATALOG_DIR;
      delete process.env.WATCHTOWER_ENABLED;
      delete process.env.WT_MANGA_ENABLED;
      process.env.WT_REPAIR_ENABLED = 'false';
      process.env.WT_BACKFILL_ENABLED = 'false';
      process.env.WT_SCHEDULE_SYNC_ENABLED = 'false';
      process.env.MANGA_AUTOINGEST_ENABLED = 'false';
      process.env.NODE_ENV = 'production';

      const syncSpy = jest.spyOn(MangaSyncService.prototype, 'execute');
      const seedRunSpy = jest.spyOn(MangaSeedService.prototype, 'run');
      const loggerSpy = jest.spyOn(Logger.prototype, 'log');
      const errSpy1 = jest.spyOn(console, 'error').mockImplementation(() => {});
      const firstCall = syncSpy.mock.calls.length;
      const firstSeedCall = seedRunSpy.mock.calls.length;
      const firstBoot = await createIsolatedWatchtower();
      let seededCounts: {
        mangaCount: number;
        chapterCount: number;
        pageCount: number;
      };
      try {
        const firstBootCall = syncSpy.mock.calls.findIndex(
          (args, index) => index >= firstCall && args[0] === 'boot',
        );
        expect(firstBootCall).toBeGreaterThanOrEqual(firstCall);
        const bootStatus = await syncSpy.mock.results[firstBootCall]!.value;
        const bootSummary = await seedRunSpy.mock.results[firstSeedCall]!.value;
        expect(bootSummary.failures).toEqual([]);
        expect(bootStatus.lastResult).toEqual({
          imported: bootSummary.imported,
          skipped: bootSummary.skipped,
          failures: 0,
        });

        const [mangaCount, chapterCount, pageCount] = await Promise.all([
          prisma().manga.count({ where: { slug: { in: builtInSlugs } } }),
          prisma().mangaChapter.count({
            where: { manga: { slug: { in: builtInSlugs } } },
          }),
          prisma().mangaPage.count({
            where: { chapter: { manga: { slug: { in: builtInSlugs } } } },
          }),
        ]);
        expect({ mangaCount, chapterCount, pageCount }).toEqual({
          mangaCount: 2,
          chapterCount: 8,
          pageCount: 45,
        });
        seededCounts = { mangaCount, chapterCount, pageCount };

        const structuredLogs = loggerSpy.mock.calls
          .map(([message]) => String(message))
          .filter((message) => {
            try {
              return JSON.parse(message).event === 'manga-sync.completed';
            } catch {
              return false;
            }
          });
        expect(
          structuredLogs.some(
            (message) => JSON.parse(message).trigger === 'boot',
          ),
        ).toBe(true);
        expect(firstBoot.mocks.repair.sweep).not.toHaveBeenCalled();
        expect(firstBoot.mocks.jobs.enqueue).not.toHaveBeenCalled();
        expect(firstBoot.mocks.catalog.scanAll).not.toHaveBeenCalled();
      } finally {
        errSpy1.mockRestore();
        await firstBoot.app.close();
      }

      // Second boot with WATCHTOWER_ENABLED='false' in production must not duplicate
      process.env.WATCHTOWER_ENABLED = 'false';
      const errSpy2 = jest.spyOn(console, 'error').mockImplementation(() => {});
      const secondCall = syncSpy.mock.calls.length;
      const secondSeedCall = seedRunSpy.mock.calls.length;
      const secondBoot = await createIsolatedWatchtower();
      try {
        const secondBootCall = syncSpy.mock.calls.findIndex(
          (args, index) => index >= secondCall && args[0] === 'boot',
        );
        expect(secondBootCall).toBeGreaterThanOrEqual(secondCall);
        const secondBootStatus =
          await syncSpy.mock.results[secondBootCall]!.value;
        const secondBootSummary =
          await seedRunSpy.mock.results[secondSeedCall]!.value;
        expect(secondBootSummary.failures).toEqual([]);
        expect(secondBootStatus.lastResult?.failures).toBe(0);
        await secondBoot.moduleRef.get(WatchtowerScheduler).mangaTick();
        const [mangaCount, chapterCount, pageCount] = await Promise.all([
          prisma().manga.count({ where: { slug: { in: builtInSlugs } } }),
          prisma().mangaChapter.count({
            where: { manga: { slug: { in: builtInSlugs } } },
          }),
          prisma().mangaPage.count({
            where: { chapter: { manga: { slug: { in: builtInSlugs } } } },
          }),
        ]);
        expect({ mangaCount, chapterCount, pageCount }).toEqual(seededCounts);
      } finally {
        errSpy2.mockRestore();
        await secondBoot.app.close();
        loggerSpy.mockRestore();
        seedRunSpy.mockRestore();
        syncSpy.mockRestore();
      }
    });

    it('runs manga seed on boot and periodic cron when WATCHTOWER_ENABLED=true without calling external services', async () => {
      const slug = `qa-wt-boot-${runId}`;
      createdSlugs.push(slug);
      const dir = await makeCatalogDir();
      await mkdir(join(dir, 'assets'), { recursive: true });

      const p1 = await createWebpBuffer(50, 100, 210);
      await writeFile(join(dir, 'assets/01.webp'), p1);
      await writeManifest(dir, [
        {
          manga: slug,
          chapter: 'Capítulo 1',
          chapterNumber: 1,
          title: 'Capítulo 1',
          language: 'pt-BR',
          page: 1,
          file: 'assets/01.webp',
          bytes: p1.length,
          sha256: sha256Hex(p1),
          mangaMetadata: makeMangaMetadata(slug, `WT Boot ${runId}`),
          chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
        },
      ]);

      process.env.MANGA_CATALOG_DIR = dir;
      process.env.WATCHTOWER_ENABLED = 'true';
      process.env.WT_REPAIR_ENABLED = 'false';
      process.env.WT_BACKFILL_ENABLED = 'false';
      process.env.WT_SCHEDULE_SYNC_ENABLED = 'false';
      process.env.MANGA_AUTOINGEST_ENABLED = 'false';
      delete process.env.WT_MANGA_ENABLED;
      process.env.NODE_ENV = 'production';

      const syncSpy = jest.spyOn(MangaSyncService.prototype, 'execute');
      const seedRunSpy = jest.spyOn(MangaSeedService.prototype, 'run');
      const loggerSpy = jest.spyOn(Logger.prototype, 'log');
      const bootCallOffset = syncSpy.mock.calls.length;
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      const { app, moduleRef, mocks } = await createIsolatedWatchtower();

      try {
        const bootCall = syncSpy.mock.calls.findIndex(
          (args, index) => index >= bootCallOffset && args[0] === 'boot',
        );
        expect(bootCall).toBeGreaterThanOrEqual(bootCallOffset);
        const bootStatus = await syncSpy.mock.results[bootCall]!.value;
        const bootSummary = await seedRunSpy.mock.results.at(-1)!.value;
        expect(bootSummary.failures).toEqual([]);
        expect(bootStatus.lastResult).toEqual({
          imported: bootSummary.imported,
          skipped: bootSummary.skipped,
          failures: 0,
        });

        const ch1 = await prisma().mangaChapter.findUnique({
          where: { id: `${slug}:1:pt-br` },
        });
        expect(ch1).toBeTruthy();

        expect(
          loggerSpy.mock.calls.some(([message]) => {
            try {
              const event = JSON.parse(String(message)) as {
                event?: string;
                trigger?: string;
              };
              return (
                event.event === 'manga-sync.completed' &&
                event.trigger === 'boot'
              );
            } catch {
              return false;
            }
          }),
        ).toBe(true);

        const schedulerRegistry = moduleRef.get(SchedulerRegistry);
        expect(schedulerRegistry.getCronJobs().size).toBeGreaterThanOrEqual(1);

        const p2 = await createWebpBuffer(150, 210, 80);
        await writeFile(join(dir, 'assets/02.webp'), p2);
        await writeManifest(dir, [
          {
            manga: slug,
            chapter: 'Capítulo 1',
            chapterNumber: 1,
            title: 'Capítulo 1',
            language: 'pt-BR',
            page: 1,
            file: 'assets/01.webp',
            bytes: p1.length,
            sha256: sha256Hex(p1),
            mangaMetadata: makeMangaMetadata(slug, `WT Boot ${runId}`),
            chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
          },
          {
            manga: slug,
            chapter: 'Capítulo 2',
            chapterNumber: 2,
            title: 'Capítulo 2',
            language: 'pt-BR',
            page: 1,
            file: 'assets/02.webp',
            bytes: p2.length,
            sha256: sha256Hex(p2),
            mangaMetadata: makeMangaMetadata(slug, `WT Boot ${runId}`),
            chapterMetadata: makeChapterMetadata(2, 'Capítulo 2'),
          },
        ]);

        await prisma().siteSetting.upsert({
          where: { key: 'manga.sync.lastRunAt' },
          update: {
            value: new Date(Date.now() - 61 * 60_000).toISOString(),
          },
          create: {
            key: 'manga.sync.lastRunAt',
            value: new Date(Date.now() - 61 * 60_000).toISOString(),
          },
        });
        const tickCallOffset = syncSpy.mock.calls.length;
        await moduleRef.get(WatchtowerScheduler).mangaTick();
        const tickCall = syncSpy.mock.calls.findIndex(
          (args, index) => index >= tickCallOffset && args[0] === 'tick',
        );
        expect(tickCall).toBeGreaterThanOrEqual(tickCallOffset);
        const tickStatus = await syncSpy.mock.results[tickCall]!.value;
        const tickSummary = await seedRunSpy.mock.results.at(-1)!.value;
        expect(tickSummary.failures).toEqual([]);
        expect(tickStatus.lastResult?.failures).toBe(0);

        const ch2 = await prisma().mangaChapter.findUnique({
          where: { id: `${slug}:2:pt-br` },
        });
        expect(ch2).toBeTruthy();

        expect(mocks.repair.sweep).not.toHaveBeenCalled();
        expect(mocks.jobs.enqueue).not.toHaveBeenCalled();
        expect(mocks.catalog.scanAll).not.toHaveBeenCalled();
      } finally {
        errSpy.mockRestore();
        await app.close();
        loggerSpy.mockRestore();
        seedRunSpy.mockRestore();
        syncSpy.mockRestore();
      }
    });

    it('respects WT_MANGA_ENABLED=false opt-out in production and WATCHTOWER_ENABLED=false in development', async () => {
      const slug = `qa-wt-optout-${runId}`;
      createdSlugs.push(slug);
      const dir = await makeCatalogDir();
      await mkdir(join(dir, 'assets'), { recursive: true });

      const p1 = await createWebpBuffer(70, 70, 70);
      await writeFile(join(dir, 'assets/01.webp'), p1);
      await writeManifest(dir, [
        {
          manga: slug,
          chapter: 'Capítulo 1',
          chapterNumber: 1,
          title: 'Capítulo 1',
          language: 'pt-BR',
          page: 1,
          file: 'assets/01.webp',
          bytes: p1.length,
          sha256: sha256Hex(p1),
          mangaMetadata: makeMangaMetadata(slug, `WT OptOut ${runId}`),
          chapterMetadata: makeChapterMetadata(1, 'Capítulo 1'),
        },
      ]);

      // 1. Production + WT_MANGA_ENABLED=false => opt-out
      process.env.MANGA_CATALOG_DIR = dir;
      process.env.NODE_ENV = 'production';
      delete process.env.WATCHTOWER_ENABLED;
      process.env.WT_MANGA_ENABLED = 'false';
      process.env.WT_REPAIR_ENABLED = 'false';
      process.env.MANGA_AUTOINGEST_ENABLED = 'false';

      const errSpy1 = jest.spyOn(console, 'error').mockImplementation(() => {});
      const first = await createIsolatedWatchtower();
      try {
        await first.moduleRef.get(WatchtowerScheduler).mangaTick();
        await new Promise((r) => setTimeout(r, 100));
        expect(await prisma().manga.findUnique({ where: { slug } })).toBeNull();
      } finally {
        errSpy1.mockRestore();
        await first.app.close();
      }

      // 2. Development + WATCHTOWER_ENABLED=false => disabled
      process.env.NODE_ENV = 'development';
      process.env.WATCHTOWER_ENABLED = 'false';
      delete process.env.WT_MANGA_ENABLED;
      const errSpy2 = jest.spyOn(console, 'error').mockImplementation(() => {});
      const second = await createIsolatedWatchtower();
      try {
        await second.moduleRef.get(WatchtowerScheduler).mangaTick();
        const logs = errSpy2.mock.calls.map((c) => c.map(String).join(' '));
        expect(
          logs.some((l) =>
            l.includes(
              '[WATCHTOWER] tarefas de anime desabilitadas (WATCHTOWER_ENABLED!=true)',
            ),
          ),
        ).toBe(true);
        expect(await prisma().manga.findUnique({ where: { slug } })).toBeNull();
      } finally {
        errSpy2.mockRestore();
        await second.app.close();
      }
    });
  });

  describe('admin manga sync settings and run', () => {
    const settingKeys = [
      'manga.sync.enabled',
      'manga.sync.intervalMinutes',
      'manga.sync.lastRunAt',
      'manga.sync.lastResult',
    ];
    let adminAgent: ReturnType<typeof request.agent>;
    let readerAgent: ReturnType<typeof request.agent>;
    const userIds: string[] = [];

    beforeAll(async () => {
      const password = 'QaPassword123!';
      const admin = await createTestUser(
        `manga-sync-admin-${runId}@example.com`,
        password,
        'Sync Admin',
        Role.ADMIN,
        true,
      );
      const reader = await createTestUser(
        `manga-sync-reader-${runId}@example.com`,
        password,
        'Sync Reader',
        Role.USER,
        true,
      );
      userIds.push(admin.id, reader.id);
      adminAgent = request.agent(getHttpServer());
      readerAgent = request.agent(getHttpServer());
      await adminAgent
        .post('/auth/login')
        .send({ email: admin.email, password })
        .expect(200);
      await readerAgent
        .post('/auth/login')
        .send({ email: reader.email, password })
        .expect(200);
    });

    beforeEach(async () => {
      for (let i = 0; i < 30; i += 1) {
        const res = await adminAgent.get('/admin/mangas/sync/settings');
        if (res.status !== 200 || !res.body?.running) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      await prisma().siteSetting.deleteMany({
        where: { key: { in: settingKeys } },
      });
      process.env.WT_MANGA_ENABLED = 'true';
      process.env.MANGA_AUTOINGEST_ENABLED = 'false';
    });

    afterAll(async () => {
      await prisma().siteSetting.deleteMany({
        where: { key: { in: settingKeys } },
      });
      if (userIds.length) {
        await prisma().adminAuditLog.deleteMany({
          where: { adminId: { in: userIds } },
        });
        await prisma().user.deleteMany({ where: { id: { in: userIds } } });
      }
    });

    it('requires admin authentication on all endpoints', async () => {
      await request(getHttpServer())
        .get('/admin/mangas/sync/settings')
        .expect(401);
      await request(getHttpServer())
        .patch('/admin/mangas/sync/settings')
        .send({ enabled: false, intervalMinutes: 60 })
        .expect(401);
      await request(getHttpServer())
        .post('/admin/mangas/sync/run')
        .send({})
        .expect(401);
      await readerAgent.get('/admin/mangas/sync/settings').expect(403);
      await readerAgent
        .patch('/admin/mangas/sync/settings')
        .send({ enabled: false, intervalMinutes: 60 })
        .expect(403);
      await readerAgent.post('/admin/mangas/sync/run').send({}).expect(403);
    });

    it('returns defaults and persists valid settings with integer bounds', async () => {
      const initial = await adminAgent
        .get('/admin/mangas/sync/settings')
        .expect(200);
      expect(initial.body).toEqual({
        enabled: true,
        intervalMinutes: 60,
        blockedByEnv: false,
        running: false,
        lastRunAt: null,
        lastResult: null,
      });
      const saved = await adminAgent
        .patch('/admin/mangas/sync/settings')
        .send({ enabled: false, intervalMinutes: 1440 })
        .expect(200);
      expect(saved.body).toEqual({
        enabled: false,
        intervalMinutes: 1440,
        blockedByEnv: false,
        running: false,
        lastRunAt: null,
        lastResult: null,
      });
      expect(
        (await adminAgent.get('/admin/mangas/sync/settings').expect(200)).body,
      ).toEqual(saved.body);
      await expect(
        prisma().siteSetting.findMany({ where: { key: { in: settingKeys } } }),
      ).resolves.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: 'manga.sync.enabled',
            value: 'false',
          }),
          expect.objectContaining({
            key: 'manga.sync.intervalMinutes',
            value: '1440',
          }),
        ]),
      );
    });

    it.each([
      [{ enabled: true, intervalMinutes: 14 }],
      [{ enabled: true, intervalMinutes: 1441 }],
      [{ enabled: true, intervalMinutes: 15.5 }],
      [{ enabled: 'true', intervalMinutes: 60 }],
      [{ enabled: true, intervalMinutes: 60, extra: true }],
    ])('rejects invalid settings payload %j', async (body) => {
      await adminAgent
        .patch('/admin/mangas/sync/settings')
        .send(body)
        .expect(400);
    });

    it('allows a manual run while paused, persists result, and rejects environment block', async () => {
      const emptyCatalog = await makeCatalogDir();
      await writeManifest(emptyCatalog, []);
      process.env.MANGA_CATALOG_DIR = emptyCatalog;
      await adminAgent
        .patch('/admin/mangas/sync/settings')
        .send({ enabled: false, intervalMinutes: 60 })
        .expect(200);

      const result = await adminAgent
        .post('/admin/mangas/sync/run')
        .send({})
        .expect(201);
      expect(result.body).toEqual(
        expect.objectContaining({
          enabled: false,
          intervalMinutes: 60,
          blockedByEnv: false,
          running: false,
          lastResult: {
            imported: expect.any(Number),
            skipped: expect.any(Number),
            failures: expect.any(Number),
          },
        }),
      );
      expect(typeof result.body.lastRunAt).toBe('string');
      const persisted = await adminAgent
        .get('/admin/mangas/sync/settings')
        .expect(200);
      expect(persisted.body.lastRunAt).toBe(result.body.lastRunAt);
      expect(persisted.body.lastResult).toEqual(result.body.lastResult);

      process.env.WT_MANGA_ENABLED = 'false';
      const blocked = await adminAgent
        .get('/admin/mangas/sync/settings')
        .expect(200);
      expect(blocked.body.blockedByEnv).toBe(true);
      await adminAgent.post('/admin/mangas/sync/run').send({}).expect(409);
    });
  });
});

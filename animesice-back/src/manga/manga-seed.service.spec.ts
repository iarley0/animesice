import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MangaStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaSeedService } from './manga-seed.service';
import { MangaService } from './manga.service';

type Entry = {
  manga: string;
  chapter: string;
  chapterNumber: number;
  title: string;
  language: string;
  page: number;
  file: string;
  bytes: number;
  sha256: string;
  expectedPages: number;
  mangaMetadata: Record<string, unknown>;
  chapterMetadata: Record<string, unknown>;
};

const validManga = {
  slug: 'seed-case',
  title: 'Seed Case',
  synopsis: 'A test manga',
  status: MangaStatus.ONGOING,
  credits: 'Seed team',
  sourceUrl: 'https://example.test/manga',
  license: 'CC-BY-4.0',
};

const validChapter = {
  number: 1,
  title: 'Chapter One',
  language: 'en',
  credits: 'Seed team',
  sourceUrl: 'https://example.test/chapter',
  license: 'CC-BY-4.0',
};

describe('MangaSeedService', () => {
  let root: string;
  let outside: string;
  let previousCatalogDir: string | undefined;
  let prisma: {
    manga: { findUnique: jest.Mock };
    mangaChapter: { findUnique: jest.Mock };
  };
  let manga: { importSeedChapter: jest.Mock };
  let service: MangaSeedService;
  let targetExists = false;
  let targetDisabled = false;

  const makePage = (text: string) => {
    const buffer = Buffer.alloc(16);
    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(8, 4);
    buffer.write('WEBP', 8, 'ascii');
    buffer.write(text, 12, 'ascii');
    return buffer;
  };

  const entryFor = (buffer: Buffer, overrides: Partial<Entry> = {}): Entry => ({
    manga: 'seed-case',
    chapter: 'one',
    chapterNumber: 1,
    title: 'Chapter One',
    language: 'en',
    page: 1,
    file: 'pages/one.webp',
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    expectedPages: 1,
    mangaMetadata: validManga,
    chapterMetadata: validChapter,
    ...overrides,
  });

  const writeCatalog = async (entries: Entry[]) => {
    await writeFile(
      join(root, 'manifest.json'),
      JSON.stringify({ version: 1, entries }),
    );
  };

  const run = async () => {
    return service.run();
  };

  beforeEach(async () => {
    previousCatalogDir = process.env.MANGA_CATALOG_DIR;
    root = await mkdtemp(join(tmpdir(), 'manga-seed-spec-'));
    outside = await mkdtemp(join(tmpdir(), 'manga-seed-outside-'));
    await mkdir(join(root, 'pages'));
    process.env.MANGA_CATALOG_DIR = root;
    prisma = {
      manga: { findUnique: jest.fn() },
      mangaChapter: { findUnique: jest.fn() },
    };
    targetExists = false;
    targetDisabled = false;
    prisma.manga.findUnique.mockImplementation(({ where }) =>
      where.slug === 'seed-case'
        ? targetDisabled
          ? { id: 'seed-case-id', enabled: false }
          : null
        : { id: where.slug, enabled: false },
    );
    prisma.mangaChapter.findUnique.mockImplementation(({ where }) =>
      where.id === 'seed-case:1:en'
        ? targetExists
          ? { id: where.id }
          : null
        : { id: where.id },
    );
    manga = {
      importSeedChapter: jest.fn().mockResolvedValue({ id: 'seed-case:1:en' }),
    };
    service = new MangaSeedService(
      manga as unknown as MangaService,
      prisma as unknown as PrismaService,
    );
  });

  afterEach(async () => {
    if (previousCatalogDir === undefined) delete process.env.MANGA_CATALOG_DIR;
    else process.env.MANGA_CATALOG_DIR = previousCatalogDir;
    await Promise.all([
      rm(root, { recursive: true, force: true }),
      rm(outside, { recursive: true, force: true }),
    ]);
  });

  it('verifies actual bytes and metadata, sorts pages, and imports a chapter once', async () => {
    const first = makePage('a');
    const second = makePage('b');
    await writeFile(join(root, 'pages/one.webp'), first);
    await writeFile(join(root, 'pages/two.webp'), second);
    const records = [
      entryFor(second, { page: 2, file: 'pages/two.webp', expectedPages: 2 }),
      entryFor(first, { page: 1, expectedPages: 2 }),
    ];
    await writeCatalog(records);

    const summary = await run();

    expect(summary).toMatchObject({ imported: 1, failures: [] });
    expect(summary.skipped).toBeGreaterThan(0);
    expect(manga.importSeedChapter).toHaveBeenCalledWith(
      'seed-case',
      expect.objectContaining({ number: 1, language: 'en' }),
      [
        { buffer: first, mime: 'image/webp' },
        { buffer: second, mime: 'image/webp' },
      ],
      expect.objectContaining({ slug: 'seed-case' }),
    );
  });

  it('rejects corrupted digest, non-WebP content, and declared byte mismatch', async () => {
    const bytes = makePage('x');
    await writeFile(join(root, 'pages/one.webp'), bytes);
    const badDigest = entryFor(bytes, { sha256: '0'.repeat(64) });
    const badHeader = Buffer.from(bytes);
    badHeader.write('NOPE', 8, 'ascii');
    await writeFile(join(root, 'pages/one.webp'), badHeader);
    await writeCatalog([entryFor(bytes)]);
    const headerResult = await run();
    expect(headerResult.failures.join('\n')).toContain('Integridade inválida');

    await writeFile(join(root, 'pages/one.webp'), bytes);
    await writeCatalog([badDigest]);
    const digestResult = await run();
    expect(digestResult.failures.join('\n')).toContain('Integridade inválida');

    await writeCatalog([entryFor(bytes, { bytes: bytes.length + 1 })]);
    const sizeResult = await run();
    expect(sizeResult.failures.join('\n')).toContain('Tamanho inválido');
    expect(manga.importSeedChapter).not.toHaveBeenCalled();
  });

  it('rejects traversal and symlink paths that resolve outside the catalog', async () => {
    const bytes = makePage('x');
    const outsideFile = join(outside, 'outside.webp');
    await writeFile(outsideFile, bytes);
    await writeCatalog([
      entryFor(bytes, { file: '../manga-seed-outside/outside.webp' }),
    ]);
    const traversal = await run();
    expect(traversal.failures.join('\n')).toContain('Asset fora do catálogo');

    await symlink(outsideFile, join(root, 'pages/link.webp'));
    await writeCatalog([entryFor(bytes, { file: 'pages/link.webp' })]);
    const linked = await run();
    expect(linked.failures.join('\n')).toContain('Asset fora do catálogo');
    expect(manga.importSeedChapter).not.toHaveBeenCalled();
  });

  it('rejects invalid DTO metadata, conflicting records, and page gaps', async () => {
    const bytes = makePage('x');
    await writeFile(join(root, 'pages/one.webp'), bytes);
    await writeCatalog([
      entryFor(bytes, {
        chapterMetadata: { ...validChapter, language: 'not valid!' },
      }),
    ]);
    expect((await run()).failures.join('\n')).toContain(
      'chapterMetadata inválido',
    );

    const conflicting = entryFor(bytes, { title: 'Conflicting title' });
    await writeCatalog([entryFor(bytes), conflicting]);
    expect((await run()).failures.join('\n')).toContain(
      'Metadados conflitantes',
    );

    await writeCatalog([entryFor(bytes, { page: 2, expectedPages: 2 })]);
    expect((await run()).failures.join('\n')).toContain(
      'Ordem/quantidade de páginas inválida',
    );
    expect(manga.importSeedChapter).not.toHaveBeenCalled();
  });

  it('enforces manifest page and byte limits before import', async () => {
    const bytes = makePage('x');
    await writeFile(join(root, 'pages/one.webp'), bytes);
    await writeCatalog([entryFor(bytes, { page: 101, expectedPages: 101 })]);
    expect((await run()).failures.join('\n')).toContain(
      'Registro inválido no manifesto',
    );

    await writeCatalog([entryFor(bytes, { bytes: 4 * 1024 * 1024 + 1 })]);
    expect((await run()).failures.join('\n')).toContain(
      'Registro inválido no manifesto',
    );

    await writeCatalog([entryFor(bytes, { expectedPages: 2 })]);
    expect((await run()).failures.join('\n')).toContain(
      'Ordem/quantidade de páginas inválida',
    );
    expect(manga.importSeedChapter).not.toHaveBeenCalled();
  });

  it('skips existing chapters and disabled manga, and treats reruns as idempotent', async () => {
    const bytes = makePage('x');
    await writeFile(join(root, 'pages/one.webp'), bytes);
    await writeCatalog([entryFor(bytes)]);
    const first = await run();
    expect(first.imported).toBe(1);

    targetExists = true;
    expect(await run()).toMatchObject({ imported: 0, failures: [] });
    expect((await run()).skipped).toBeGreaterThan(0);
    expect(manga.importSeedChapter).toHaveBeenCalledTimes(1);

    targetExists = false;
    targetDisabled = true;
    expect(await run()).toMatchObject({ imported: 0, failures: [] });
    expect(manga.importSeedChapter).toHaveBeenCalledTimes(1);
  });
});

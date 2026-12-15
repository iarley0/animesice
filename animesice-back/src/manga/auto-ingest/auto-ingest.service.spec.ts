import sharp from 'sharp';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaService } from '../manga.service';
import { MangaAutoIngestService, type FetchBytes } from './auto-ingest.service';
import { commonsFileUrl, type StaticWorkDef } from './static-source';
import type { MangalivreSourceDef } from './mangalivre-source';

const ML_WORK_URL = 'https://mangalivre.to/manga/one-piece-ptbr/';
const ML_CH1_URL = 'https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/';
const ML_CH2_URL = 'https://mangalivre.to/manga/one-piece-ptbr/capitulo-2/';
const ML_IMG1 =
  'https://mangalivre.to/wp-content/uploads/WP-manga/data/manga_one-piece-ptbr/abc123/001.webp';
const ML_IMG2 =
  'https://mangalivre.to/wp-content/uploads/WP-manga/data/manga_one-piece-ptbr/abc123/002.webp';
const ML_SITEMAP_URL = 'https://mangalivre.to/wp-manga-sitemap.xml';
const ML_NARUTO_WORK_URL = 'https://mangalivre.to/manga/naruto/';
const ML_NARUTO_CH1_URL = 'https://mangalivre.to/manga/naruto/capitulo-1/';
const ML_NARUTO_IMG1 =
  'https://mangalivre.to/wp-content/uploads/WP-manga/data/manga_naruto/xyz789/001.webp';
const onePiece: MangalivreSourceDef = {
  slug: 'one-piece',
  workUrl: ML_WORK_URL,
  language: 'pt-BR',
};

function mangalivreListHtml(
  chapters: Array<{ suffix: string; title: string }>,
  sourceSlug = 'one-piece-ptbr',
  title = 'One Piece',
): Buffer {
  const boxes = chapters
    .map(
      ({ suffix, title: chapterTitle }) =>
        `<div class="chapter-box"><a href="https://mangalivre.to/manga/${sourceSlug}/capitulo-${suffix}/">${chapterTitle}</a></div>`,
    )
    .join('');
  return Buffer.from(
    `<html><body><h1>${title}</h1>` +
      `<div class="description-summary"><p>Sinopse de ${title}.</p></div>` +
      `<div class="c-blog__heading"><h4>Detalhes</h4></div>` +
      `<h5>Autor(es)</h5><div class="author-content">Eiichiro Oda</div>` +
      `<div class="genres-content"><a href="/genre/action">Action</a></div>` +
      `<h5>Status</h5><div class="summary-content">Em Andamento</div>` +
      `${boxes}</body></html>`,
  );
}

function mangalivreSitemapXml(workUrls: string[]): Buffer {
  const urls = workUrls
    .map((workUrl) => `<url><loc>${workUrl}</loc></url>`)
    .join('');
  return Buffer.from(`<urlset>${urls}</urlset>`);
}

function mangalivreChapterHtml(images: string[]): Buffer {
  const imgs = images
    .map(
      (u) =>
        `<div class="page-break"><img class="wp-manga-chapter-img" src=" ${u}"></div>`,
    )
    .join('');
  return Buffer.from(
    `<html><body><div class="reading-content">${imgs}</div></body></html>`,
  );
}

describe('MangaAutoIngestService', () => {
  let png: Buffer;
  let existingChapters: Set<string>;
  let mangaExists: boolean;
  let mangaOverrides: Map<string, { enabled: boolean } | null>;
  let cursorSlug: string | null;
  let importResult: { id: string } | null;
  let routes: Map<string, Buffer>;
  let failingUrls: Set<string>;
  let fetchBytes: FetchBytes;
  let importSeedChapter: jest.Mock;
  let service: MangaAutoIngestService;
  let savedEnv: Record<string, string | undefined>;

  function prepareMangalivre(
    chapters: Array<{ suffix: string; title: string }> = [
      { suffix: '1', title: 'Capitulo 1' },
    ],
  ): void {
    routes.set(ML_WORK_URL, mangalivreListHtml(chapters));
    routes.set(ML_CH1_URL, mangalivreChapterHtml([ML_IMG1]));
    routes.set(ML_CH2_URL, mangalivreChapterHtml([ML_IMG2]));
    routes.set(ML_IMG1, png);
    routes.set(ML_IMG2, png);
    routes.set(ML_SITEMAP_URL, Buffer.from('<urlset></urlset>'));
  }

  function prepareNarutoViaSitemap(): void {
    routes.set(
      ML_SITEMAP_URL,
      mangalivreSitemapXml([ML_WORK_URL, ML_NARUTO_WORK_URL]),
    );
    routes.set(
      ML_NARUTO_WORK_URL,
      mangalivreListHtml(
        [{ suffix: '1', title: 'Capitulo 1' }],
        'naruto',
        'Naruto',
      ),
    );
    routes.set(ML_NARUTO_CH1_URL, mangalivreChapterHtml([ML_NARUTO_IMG1]));
    routes.set(ML_NARUTO_IMG1, png);
  }

  beforeEach(async () => {
    savedEnv = {
      NODE_ENV: process.env.NODE_ENV,
      MANGA_AUTOINGEST_ENABLED: process.env.MANGA_AUTOINGEST_ENABLED,
      MANGA_AUTOINGEST_MAX_CHAPTERS: process.env.MANGA_AUTOINGEST_MAX_CHAPTERS,
    };
    process.env.NODE_ENV = 'production';
    delete process.env.MANGA_AUTOINGEST_ENABLED;
    delete process.env.MANGA_AUTOINGEST_MAX_CHAPTERS;

    png = await sharp({
      create: { width: 6, height: 6, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    existingChapters = new Set<string>();
    mangaExists = true;
    mangaOverrides = new Map();
    cursorSlug = null;
    importResult = { id: 'created' };
    failingUrls = new Set();
    routes = new Map();
    fetchBytes = jest.fn(async (url: string, _maxBytes: number) => {
      if (failingUrls.has(url)) throw new Error('HTTP 404');
      const buffer = routes.get(url);
      if (!buffer) throw new Error(`sem rota: ${url}`);
      return buffer;
    });
    importSeedChapter = jest.fn().mockImplementation(async () => importResult);
    const prisma = {
      mangaChapter: {
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
          existingChapters.has(where.id) ? { id: where.id } : null,
        ),
        findMany: jest.fn(async ({ where }: { where: { mangaId: string } }) => {
          const slug = where.mangaId.replace(/^manga-/, '');
          if (slug === 'a-db-error') throw new Error('chapter lookup failed');
          return [...existingChapters]
            .filter((id) => id.split(':')[0] === slug)
            .map((id) => ({ id }));
        }),
        groupBy: jest.fn(
          async ({ where }: { where: { mangaId: { in: string[] } } }) => {
            const counts = new Map<string, number>();
            for (const chapterId of existingChapters) {
              const slug = chapterId.split(':')[0]!;
              const mangaId = `manga-${slug}`;
              counts.set(mangaId, (counts.get(mangaId) ?? 0) + 1);
            }
            return where.mangaId.in
              .filter((mangaId) => counts.has(mangaId))
              .map((mangaId) => ({
                mangaId,
                _count: { id: counts.get(mangaId)! },
              }));
          },
        ),
      },
      siteSetting: {
        findUnique: jest.fn(async () =>
          cursorSlug ? { value: cursorSlug } : null,
        ),
        upsert: jest.fn(async ({ update }: { update: { value: string } }) => {
          cursorSlug = update.value;
          return {};
        }),
      },
      manga: {
        findUnique: jest.fn(async ({ where }: { where: { slug: string } }) => {
          const slug = where.slug;
          if (mangaOverrides.has(slug)) {
            const override = mangaOverrides.get(slug);
            return override
              ? { id: `manga-${slug}`, slug, enabled: override.enabled }
              : null;
          }
          return mangaExists
            ? { id: `manga-${slug}`, slug, enabled: true }
            : null;
        }),
        findMany: jest.fn(
          async ({ where }: { where: { slug: { in: string[] } } }) => {
            if (where.slug.in.includes('a-manga-error')) {
              throw new Error('manga lookup failed');
            }
            return where.slug.in
              .filter((slug) => {
                if (mangaOverrides.has(slug)) {
                  return mangaOverrides.get(slug) !== null;
                }
                return mangaExists;
              })
              .map((slug) => ({
                id: `manga-${slug}`,
                slug,
                enabled: mangaOverrides.get(slug)?.enabled ?? true,
              }));
          },
        ),
      },
    };
    service = new MangaAutoIngestService(
      prisma as unknown as PrismaService,
      { importSeedChapter } as unknown as MangaService,
    );
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('imports a static public-domain work from Commons file URLs', async () => {
    const work: StaticWorkDef = {
      slug: 'obra-teste',
      metadata: {
        slug: 'obra-teste',
        title: 'Obra Teste',
        synopsis: 'sinopse',
        author: 'Autor Teste',
        genres: ['historical'],
        languages: ['pt-BR'],
        status: 'COMPLETED',
      },
      chapters: [
        {
          number: 1,
          title: 'Capítulo 1',
          language: 'pt-BR',
          files: ['Test File.jpg'],
        },
      ],
    };
    routes.set(commonsFileUrl('Test File.jpg'), png);

    const summary = await service.run(fetchBytes, [work], []);

    expect(summary).toEqual({
      imported: 1,
      skipped: 0,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
    });
    const [slug, metadata] = importSeedChapter.mock.calls[0] as unknown[];
    expect(slug).toBe('obra-teste');
    expect(metadata).toEqual({
      number: 1,
      title: 'Capítulo 1',
      language: 'pt-BR',
    });
  });

  it('imports the oldest missing MangaLivre chapter with metadata extracted from the work page', async () => {
    // Obra ausente no DB: o lookup único por mangaId trata o conjunto de
    // capítulos existentes como vazio (Minor 3), então o capítulo mais
    // antigo ausente é o 1. O salto ch1-existente → ch2 segue coberto pelo
    // teste de ordenação por profundidade, onde a obra existe no DB.
    mangaExists = false;
    prepareMangalivre([
      { suffix: '1', title: 'Capitulo 1' },
      { suffix: '2', title: 'Capitulo 2' },
    ]);

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary).toEqual({
      imported: 1,
      skipped: 0,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
      mangalivreDiscovered: 1,
      mangalivreAttempted: 1,
      mangalivrePagesFetched: 1,
      mangalivreImported: 1,
    });
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    const [slug, metadata, pages, mangaMetadata] = importSeedChapter.mock
      .calls[0] as unknown[];
    expect(slug).toBe('one-piece');
    expect(metadata).toEqual({
      number: 1,
      title: 'Capitulo 1',
      language: 'pt-BR',
    });
    expect(Object.keys(metadata as Record<string, unknown>).sort()).toEqual([
      'language',
      'number',
      'title',
    ]);
    expect(pages).toHaveLength(1);
    expect((pages as Array<{ mime: string }>)[0]!.mime).toBe('image/webp');
    expect(mangaMetadata).toMatchObject({
      slug: 'one-piece',
      title: 'One Piece',
      synopsis: 'Sinopse de One Piece.',
      status: 'ONGOING',
      languages: ['pt-BR'],
    });
    expect(mangaMetadata).not.toHaveProperty('sourceUrl');
    expect(mangaMetadata).not.toHaveProperty('credits');
    expect(mangaMetadata).not.toHaveProperty('license');
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(fetchedUrls).toContain(ML_CH1_URL);
  });

  it('passes no manga metadata when the MangaLivre work already exists', async () => {
    prepareMangalivre();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(1);
    expect(summary.mangalivreImported).toBe(1);
    expect(importSeedChapter.mock.calls[0]![3]).toBeUndefined();
  });

  it('skips a disabled MangaLivre work without fetching the chapter page', async () => {
    mangaOverrides.set('one-piece', { enabled: false });
    prepareMangalivre();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary).toEqual({
      imported: 0,
      skipped: 1,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
      mangalivreDiscovered: 1,
      mangalivreAttempted: 0,
      mangalivrePagesFetched: 0,
      mangalivreImported: 0,
    });
    expect(importSeedChapter).not.toHaveBeenCalled();
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(fetchedUrls).not.toContain(ML_WORK_URL);
    expect(fetchedUrls).not.toContain(ML_CH1_URL);
  });

  it('counts a complete MangaLivre work as one skipped without fetching chapter pages', async () => {
    existingChapters.add('one-piece:1:pt-br');
    existingChapters.add('one-piece:2:pt-br');
    prepareMangalivre([
      { suffix: '1', title: 'Capitulo 1' },
      { suffix: '2', title: 'Capitulo 2' },
    ]);

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary).toEqual({
      imported: 0,
      skipped: 1,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
      mangalivreDiscovered: 1,
      mangalivreAttempted: 1,
      mangalivrePagesFetched: 1,
      mangalivreImported: 0,
    });
    expect(importSeedChapter).not.toHaveBeenCalled();
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(fetchedUrls).not.toContain(ML_CH1_URL);
    expect(fetchedUrls).not.toContain(ML_CH2_URL);
  });

  it('isolates a broken MangaLivre image in one work and still imports from the next work', async () => {
    prepareMangalivre();
    prepareNarutoViaSitemap();
    failingUrls.add(ML_IMG1);

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(1);
    expect(summary.mangalivreDiscovered).toBe(2);
    expect(summary.mangalivreImported).toBe(1);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('one-piece:1:pt-br');
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    expect(importSeedChapter.mock.calls[0]![0]).toBe('naruto');
  });

  it('prioritizes configured MangaLivre works before discovered works', async () => {
    existingChapters.add('one-piece:1:pt-br');
    prepareMangalivre([
      { suffix: '1', title: 'Capitulo 1' },
      { suffix: '2', title: 'Capitulo 2' },
    ]);
    prepareNarutoViaSitemap();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(2);
    expect(summary.mangalivreDiscovered).toBe(2);
    expect(summary.mangalivreAttempted).toBe(2);
    expect(summary.mangalivrePagesFetched).toBe(2);
    expect(summary.mangalivreImported).toBe(2);
    expect(summary.failures).toEqual([]);
    expect(
      importSeedChapter.mock.calls.map((call: unknown[]) => call[0]),
    ).toEqual(['one-piece', 'naruto']);
    expect(
      importSeedChapter.mock.calls.map(
        (call: unknown[]) => (call[1] as { number: number }).number,
      ),
    ).toEqual([2, 1]);
  });

  it('bounds failure samples while retaining the full failure count', async () => {
    prepareMangalivre();
    const slugs = Array.from({ length: 12 }, (_, index) => `obra-${index}`);
    routes.set(
      ML_SITEMAP_URL,
      mangalivreSitemapXml([
        ML_WORK_URL,
        ...slugs.map((slug) => `https://mangalivre.to/manga/${slug}/`),
      ]),
    );

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.failureCount).toBe(12);
    expect(summary.failures).toHaveLength(10);
    expect(summary.failuresTruncated).toBe(true);
    expect(summary.failures.every((failure) => failure.length <= 240)).toBe(
      true,
    );
  });

  it('discovers MangaLivre works from the sitemap deduping against the configured work', async () => {
    prepareMangalivre();
    prepareNarutoViaSitemap();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.mangalivreDiscovered).toBe(2);
    expect(summary.mangalivreAttempted).toBe(2);
    expect(summary.mangalivrePagesFetched).toBe(2);
    expect(summary.mangalivreImported).toBe(2);
    expect(summary.imported).toBe(2);
    expect(summary.failures).toEqual([]);
    expect(
      importSeedChapter.mock.calls.map((call: unknown[]) => call[0]).sort(),
    ).toEqual(['naruto', 'one-piece']);
  });

  it('respects the per-run cap with two missing MangaLivre works', async () => {
    process.env.MANGA_AUTOINGEST_MAX_CHAPTERS = '1';
    prepareMangalivre();
    prepareNarutoViaSitemap();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(1);
    expect(summary.mangalivreDiscovered).toBe(2);
    expect(summary.mangalivreImported).toBe(1);
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    expect(importSeedChapter.mock.calls[0]![0]).toBe('one-piece');
  });

  it('records a MangaLivre listing failure', async () => {
    prepareMangalivre();
    failingUrls.add(ML_WORK_URL);

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(0);
    expect(summary.mangalivreDiscovered).toBe(1);
    expect(summary.mangalivreAttempted).toBe(1);
    expect(summary.mangalivrePagesFetched).toBe(0);
    expect(summary.mangalivreImported).toBe(0);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('one-piece:pt-BR: listagem');
  });

  it('reports a MangaLivre chapter page without any valid page image as failure', async () => {
    prepareMangalivre();
    routes.set(ML_CH1_URL, mangalivreChapterHtml([]));

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(0);
    expect(summary.mangalivreDiscovered).toBe(1);
    expect(summary.mangalivreImported).toBe(0);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('nenhuma página');
    expect(importSeedChapter).not.toHaveBeenCalled();
  });

  it('records a broken MangaLivre sitemap and still imports the configured work', async () => {
    prepareMangalivre();
    failingUrls.add(ML_SITEMAP_URL);

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(1);
    expect(summary.mangalivreDiscovered).toBe(1);
    expect(summary.mangalivreImported).toBe(1);
    expect(
      summary.failures.some((failure) =>
        failure.includes('mangalivre sitemap'),
      ),
    ).toBe(true);
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    expect(importSeedChapter.mock.calls[0]![0]).toBe('one-piece');
  });

  it('records an empty parsed MangaLivre chapter list as a listing failure', async () => {
    prepareMangalivre();
    routes.set(
      ML_WORK_URL,
      Buffer.from(
        '<html><body><h1>One Piece</h1><p>sem capitulos</p></body></html>',
      ),
    );

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(0);
    expect(summary.skipped).toBe(0);
    expect(summary.mangalivreDiscovered).toBe(1);
    expect(summary.mangalivreImported).toBe(0);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain(
      'one-piece:pt-BR: listagem: nenhum capítulo encontrado',
    );
    expect(importSeedChapter).not.toHaveBeenCalled();
  });

  it('skips the MangaLivre block entirely when the budget is already spent', async () => {
    process.env.MANGA_AUTOINGEST_MAX_CHAPTERS = '1';
    // A obra estática importa primeiro e consome o teto (cap=1); o bloco
    // MangaLivre nem pode começar.
    const work: StaticWorkDef = {
      slug: 'obra-teste',
      metadata: {
        slug: 'obra-teste',
        title: 'Obra Teste',
        synopsis: 'sinopse',
        author: 'Autor Teste',
        genres: ['historical'],
        languages: ['pt-BR'],
        status: 'COMPLETED',
      },
      chapters: [
        {
          number: 1,
          title: 'Capítulo 1',
          language: 'pt-BR',
          files: ['Test File.jpg'],
        },
      ],
    };
    routes.set(commonsFileUrl('Test File.jpg'), png);

    const summary = await service.run(fetchBytes, [work], [onePiece]);

    expect(summary.imported).toBe(1);
    expect(summary.failures).toEqual([]);
    expect(summary.mangalivreDiscovered).toBeUndefined();
    expect(summary.mangalivreImported).toBeUndefined();
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(fetchedUrls).not.toContain(ML_SITEMAP_URL);
    expect(fetchedUrls).not.toContain(ML_WORK_URL);
  });

  it('prioritizes configured works and rotates discovered work pages across runs', async () => {
    const workUrlFor = (slug: string) => `https://mangalivre.to/manga/${slug}/`;
    const discoveredSlugs = Array.from(
      { length: 26 },
      (_, index) => `obra-${String(index).padStart(2, '0')}`,
    );
    existingChapters.add('one-piece:1:pt-br');
    prepareMangalivre();
    routes.set(
      ML_SITEMAP_URL,
      mangalivreSitemapXml(discoveredSlugs.map(workUrlFor)),
    );
    for (const slug of discoveredSlugs) {
      existingChapters.add(`${slug}:1:pt-br`);
      routes.set(
        workUrlFor(slug),
        mangalivreListHtml([{ suffix: '1', title: 'Capitulo 1' }], slug),
      );
    }

    const first = await service.run(fetchBytes, [], [onePiece]);
    const firstPages = (fetchBytes as unknown as jest.Mock).mock.calls
      .map((call: unknown[]) => call[0])
      .filter(
        (url: unknown) => typeof url === 'string' && url.includes('/manga/'),
      );
    expect(firstPages).toHaveLength(25);
    expect(firstPages[0]).toBe(ML_WORK_URL);
    expect(first.mangalivreDiscovered).toBe(27);
    expect(cursorSlug).toBe('obra-23');

    (fetchBytes as jest.Mock).mockClear();
    const second = await service.run(fetchBytes, [], [onePiece]);
    const secondPages = (fetchBytes as unknown as jest.Mock).mock.calls
      .map((call: unknown[]) => call[0])
      .filter(
        (url: unknown) => typeof url === 'string' && url.includes('/manga/'),
      );
    expect(secondPages).toHaveLength(25);
    expect(secondPages.slice(0, 4)).toEqual([
      ML_WORK_URL,
      workUrlFor('obra-24'),
      workUrlFor('obra-25'),
      workUrlFor('obra-00'),
    ]);
    expect(second.mangalivreAttempted).toBe(25);
    expect(second.mangalivrePagesFetched).toBe(25);
  });

  it('advances the cursor after a failing discovered candidate', async () => {
    const firstUrl = 'https://mangalivre.to/manga/a-first/';
    const nextUrl = 'https://mangalivre.to/manga/b-next/';
    prepareMangalivre();
    routes.set(ML_SITEMAP_URL, mangalivreSitemapXml([firstUrl, nextUrl]));
    routes.set(nextUrl, mangalivreListHtml([], 'b-next', 'Next'));
    failingUrls.add(firstUrl);

    routes.set(ML_WORK_URL, mangalivreListHtml([]));
    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.failureCount).toBe(3);
    expect(cursorSlug).toBe('b-next');
    expect(fetchBytes).toHaveBeenCalledWith(firstUrl, expect.any(Number));
    expect(fetchBytes).toHaveBeenCalledWith(nextUrl, expect.any(Number));
  });

  it('advances the cursor when a discovered chapter lookup rejects', async () => {
    const failingUrl = 'https://mangalivre.to/manga/a-db-error/';
    const nextUrl = 'https://mangalivre.to/manga/b-next/';
    prepareMangalivre();
    routes.set(ML_SITEMAP_URL, mangalivreSitemapXml([failingUrl, nextUrl]));
    routes.set(
      failingUrl,
      mangalivreListHtml([{ suffix: '1', title: 'Capitulo 1' }], 'a-db-error'),
    );
    routes.set(nextUrl, mangalivreListHtml([], 'b-next', 'Next'));
    existingChapters.add('one-piece:1:pt-br');

    await service.run(fetchBytes, [], [onePiece]);

    expect(cursorSlug).toBe('b-next');
    expect(fetchBytes).toHaveBeenCalledWith(nextUrl, expect.any(Number));
  });

  it('advances the cursor when MangaLivre catalog lookup rejects', async () => {
    const failingUrl = 'https://mangalivre.to/manga/a-manga-error/';
    const nextUrl = 'https://mangalivre.to/manga/b-next/';
    routes.set(ML_SITEMAP_URL, mangalivreSitemapXml([failingUrl, nextUrl]));

    await service.run(fetchBytes, [], [onePiece]);

    expect(cursorSlug).toBe('a-manga-error');
    expect(fetchBytes).not.toHaveBeenCalledWith(failingUrl, expect.any(Number));
    expect(fetchBytes).not.toHaveBeenCalledWith(nextUrl, expect.any(Number));
  });

  it('counts a configured slug only once when sitemap variants collapse to it', async () => {
    const narutoConfigured: MangalivreSourceDef = {
      slug: 'naruto',
      workUrl: ML_NARUTO_WORK_URL,
      language: 'pt-BR',
    };
    routes.set(
      ML_SITEMAP_URL,
      mangalivreSitemapXml([
        'https://mangalivre.to/manga/naruto-ptbr/',
        'https://mangalivre.to/manga/naruto/',
      ]),
    );
    routes.set(
      ML_NARUTO_WORK_URL,
      mangalivreListHtml(
        [{ suffix: '1', title: 'Capitulo 1' }],
        'naruto',
        'Naruto',
      ),
    );
    routes.set(ML_NARUTO_CH1_URL, mangalivreChapterHtml([ML_NARUTO_IMG1]));
    routes.set(ML_NARUTO_IMG1, png);

    const summary = await service.run(fetchBytes, [], [narutoConfigured]);

    expect(summary.mangalivreDiscovered).toBe(1);
    expect(summary.mangalivreImported).toBe(1);
    expect(summary.imported).toBe(1);
    expect(summary.failures).toEqual([]);
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    expect(importSeedChapter.mock.calls[0]![0]).toBe('naruto');
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(fetchedUrls).toContain(ML_NARUTO_WORK_URL);
    expect(fetchedUrls).not.toContain(
      'https://mangalivre.to/manga/naruto-ptbr/',
    );
  });

  it('does nothing when disabled or in test environment', async () => {
    process.env.MANGA_AUTOINGEST_ENABLED = 'false';
    expect(await service.run(fetchBytes, [], [])).toEqual({
      imported: 0,
      skipped: 0,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
    });
    expect(fetchBytes).not.toHaveBeenCalled();

    delete process.env.MANGA_AUTOINGEST_ENABLED;
    process.env.NODE_ENV = 'test';
    expect(await service.run(fetchBytes, [], [])).toEqual({
      imported: 0,
      skipped: 0,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
    });
    expect(fetchBytes).not.toHaveBeenCalled();
  });
});

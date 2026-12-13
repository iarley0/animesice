import sharp from 'sharp';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaService } from '../manga.service';
import { MangaAutoIngestService, type FetchBytes } from './auto-ingest.service';
import { commonsFileUrl, type StaticWorkDef } from './static-source';
import type { MangalivreSourceDef } from './mangalivre-source';

const PT_LIST_URL =
  'https://www.peppercarrot.com/pt/webcomics/peppercarrot.html';
const EN_LIST_URL =
  'https://www.peppercarrot.com/en/webcomics/peppercarrot.html';
const EP5_URL =
  'https://www.peppercarrot.com/pt/webcomic/ep05_Special-holiday-episode.html';
const EP6_URL =
  'https://www.peppercarrot.com/pt/webcomic/ep06_The-Green-Hour.html';
const EP5_HI =
  'https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/hi-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P01.jpg';
const EP5_LOW =
  'https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P01.jpg';
const EP6_LOW =
  'https://www.peppercarrot.com/0_sources/ep06_The-Green-Hour/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E06P01.jpg';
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

function listHtml(files: string[], lang: 'pt' | 'en'): Buffer {
  const links = files
    .map(
      (f) =>
        `<a href="https://www.peppercarrot.com/${lang}/webcomic/${f}.html">x</a>`,
    )
    .join('');
  return Buffer.from(`<html>${links}</html>`);
}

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

function episodeHtml(title: string, images: string[]): Buffer {
  const imgs = images.map((u) => `<img src="${u}">`).join('');
  return Buffer.from(
    `<html><head><title>${title} - Pepper&Carrot</title></head><body>${imgs}</body></html>`,
  );
}

describe('MangaAutoIngestService', () => {
  let png: Buffer;
  let existingChapters: Set<string>;
  let mangaExists: boolean;
  let mangaOverrides: Map<string, { enabled: boolean } | null>;
  let importResult: { id: string } | null;
  let routes: Map<string, Buffer>;
  let failingUrls: Set<string>;
  let fetchBytes: FetchBytes;
  let importSeedChapter: jest.Mock;
  let service: MangaAutoIngestService;
  let savedEnv: Record<string, string | undefined>;

  function baseRoutes(): Map<string, Buffer> {
    return new Map<string, Buffer>([
      [
        PT_LIST_URL,
        listHtml(['ep04_Idea', 'ep05_Special-holiday-episode'], 'pt'),
      ],
      [EN_LIST_URL, listHtml(['ep04_Idea'], 'en')],
      [EP5_URL, episodeHtml('Episódio 5: Especial', [EP5_HI])],
      [EP5_HI, png],
    ]);
  }

  function prepareMangalivre(
    chapters: Array<{ suffix: string; title: string }> = [
      { suffix: '1', title: 'Capitulo 1' },
    ],
  ): void {
    routes.set(PT_LIST_URL, listHtml([], 'pt'));
    routes.set(EN_LIST_URL, listHtml([], 'en'));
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
    existingChapters = new Set([
      'pepper-and-carrot:4:pt-br',
      'pepper-and-carrot:4:en',
    ]);
    mangaExists = true;
    mangaOverrides = new Map();
    importResult = { id: 'created' };
    failingUrls = new Set();
    routes = baseRoutes();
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
          async ({ where }: { where: { slug: { in: string[] } } }) =>
            where.slug.in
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
              })),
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

  it('imports missing episodes and skips existing ones without manual prep', async () => {
    const summary = await service.run(fetchBytes, [], []);

    expect(summary).toEqual({ imported: 1, skipped: 2, failures: [] });
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    const [slug, metadata, pages, mangaMetadata] = importSeedChapter.mock
      .calls[0] as unknown[];
    expect(slug).toBe('pepper-and-carrot');
    expect(metadata).toEqual({
      number: 5,
      title: 'Episódio 5: Especial',
      language: 'pt-BR',
    });
    expect(pages).toHaveLength(1);
    expect((pages as Array<{ mime: string }>)[0]!.mime).toBe('image/webp');
    expect(mangaMetadata).toBeUndefined();
  });

  it('passes manga metadata when the work does not exist yet', async () => {
    mangaExists = false;
    await service.run(fetchBytes, [], []);
    const mangaMetadata = importSeedChapter.mock.calls[0]![3] as {
      slug: string;
    };
    expect(mangaMetadata.slug).toBe('pepper-and-carrot');
  });

  it('falls back to the low-res variant when hi-res is missing', async () => {
    routes.set(EP5_LOW, png);
    failingUrls.add(EP5_HI);
    const summary = await service.run(fetchBytes, [], []);
    expect(summary.imported).toBe(1);
    expect(summary.failures).toEqual([]);
  });

  it('isolates a broken chapter and still imports the next one', async () => {
    routes.set(
      PT_LIST_URL,
      listHtml(
        ['ep04_Idea', 'ep05_Special-holiday-episode', 'ep06_The-Green-Hour'],
        'pt',
      ),
    );
    routes.set(EP5_HI, Buffer.from('not an image'));
    routes.set(EP6_URL, episodeHtml('Episódio 6: Hora Verde', [EP6_LOW]));
    routes.set(EP6_LOW, png);

    const summary = await service.run(fetchBytes, [], []);

    expect(summary.imported).toBe(1);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('pepper-and-carrot:5:pt-br');
  });

  it('reports an episode page without any page image as failure', async () => {
    routes.set(EP5_URL, episodeHtml('Episódio 5: Especial', []));
    const summary = await service.run(fetchBytes, [], []);
    expect(summary.imported).toBe(0);
    expect(summary.failures[0]).toContain('nenhuma página');
  });

  it('records a listing failure and continues with the other language', async () => {
    failingUrls.add(PT_LIST_URL);
    const summary = await service.run(fetchBytes, [], []);
    expect(summary.imported).toBe(0);
    expect(summary.skipped).toBe(1);
    expect(summary.failures[0]).toContain('listagem');
  });

  it('respects the per-run chapter cap', async () => {
    process.env.MANGA_AUTOINGEST_MAX_CHAPTERS = '1';
    routes.set(
      PT_LIST_URL,
      listHtml(
        ['ep04_Idea', 'ep05_Special-holiday-episode', 'ep06_The-Green-Hour'],
        'pt',
      ),
    );
    routes.set(EP6_URL, episodeHtml('Episódio 6: Hora Verde', [EP6_LOW]));
    routes.set(EP6_LOW, png);

    const summary = await service.run(fetchBytes, [], []);
    expect(summary.imported).toBe(1);
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
  });

  it('counts a null import result as skipped', async () => {
    importResult = null;
    const summary = await service.run(fetchBytes, [], []);
    expect(summary.imported).toBe(0);
    expect(summary.skipped).toBe(3);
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
    routes.set(PT_LIST_URL, listHtml([], 'pt'));
    routes.set(EN_LIST_URL, listHtml([], 'en'));
    routes.set(commonsFileUrl('Test File.jpg'), png);

    const summary = await service.run(fetchBytes, [work], []);

    expect(summary).toEqual({ imported: 1, skipped: 0, failures: [] });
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
      failures: [],
      mangalivreDiscovered: 1,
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
      failures: [],
      mangalivreDiscovered: 1,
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
      failures: [],
      mangalivreDiscovered: 1,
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

  it('orders MangaLivre candidates by depth so a work with no chapters runs first', async () => {
    existingChapters.add('one-piece:1:pt-br');
    prepareMangalivre([
      { suffix: '1', title: 'Capitulo 1' },
      { suffix: '2', title: 'Capitulo 2' },
    ]);
    prepareNarutoViaSitemap();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.imported).toBe(2);
    expect(summary.mangalivreDiscovered).toBe(2);
    expect(summary.mangalivreImported).toBe(2);
    expect(summary.failures).toEqual([]);
    expect(
      importSeedChapter.mock.calls.map((call: unknown[]) => call[0]),
    ).toEqual(['naruto', 'one-piece']);
    expect(
      importSeedChapter.mock.calls.map(
        (call: unknown[]) => (call[1] as { number: number }).number,
      ),
    ).toEqual([1, 2]);
  });

  it('discovers MangaLivre works from the sitemap deduping against the configured work', async () => {
    prepareMangalivre();
    prepareNarutoViaSitemap();

    const summary = await service.run(fetchBytes, [], [onePiece]);

    expect(summary.mangalivreDiscovered).toBe(2);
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
    expect(summary.mangalivreImported).toBe(0);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('one-piece:pt-BR: listagem');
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
        failure.includes('mangalivre: sitemap'),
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

    const summary = await service.run(fetchBytes, [], [onePiece]);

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

  it('fetches at most 25 MangaLivre work pages per run', async () => {
    routes.set(PT_LIST_URL, listHtml([], 'pt'));
    routes.set(EN_LIST_URL, listHtml([], 'en'));
    routes.set(ML_SITEMAP_URL, Buffer.from('<urlset></urlset>'));

    const workUrlFor = (slug: string) => `https://mangalivre.to/manga/${slug}/`;
    const completeSlugs = Array.from(
      { length: 26 },
      (_, i) => `obra-${String(i + 1).padStart(2, '0')}`,
    );
    const missingSlug = 'obra-missing';
    const missingWorkUrl = workUrlFor(missingSlug);
    const missingImg =
      'https://mangalivre.to/wp-content/uploads/WP-manga/data/manga_obra-missing/abc123/006.webp';

    for (const slug of completeSlugs) {
      existingChapters.add(`${slug}:1:pt-br`);
      routes.set(
        workUrlFor(slug),
        mangalivreListHtml(
          [{ suffix: '1', title: 'Capitulo 1' }],
          slug,
          `Obra ${slug}`,
        ),
      );
    }
    for (const n of [1, 2, 3, 4, 5]) {
      existingChapters.add(`${missingSlug}:${n}:pt-br`);
    }
    routes.set(
      missingWorkUrl,
      mangalivreListHtml(
        [1, 2, 3, 4, 5, 6].map((n) => ({
          suffix: String(n),
          title: `Capitulo ${n}`,
        })),
        missingSlug,
        'Obra Missing',
      ),
    );
    routes.set(
      `${missingWorkUrl}capitulo-6/`,
      mangalivreChapterHtml([missingImg]),
    );
    routes.set(missingImg, png);

    const sources: MangalivreSourceDef[] = [
      ...completeSlugs.map((slug) => ({
        slug,
        workUrl: workUrlFor(slug),
        language: 'pt-BR',
      })),
      { slug: missingSlug, workUrl: missingWorkUrl, language: 'pt-BR' },
    ];

    const summary = await service.run(fetchBytes, [], sources);

    expect(summary.imported).toBe(0);
    expect(summary.skipped).toBe(25);
    expect(summary.mangalivreDiscovered).toBe(27);
    expect(summary.mangalivreImported).toBe(0);
    expect(summary.failures).toEqual([]);
    expect(importSeedChapter).not.toHaveBeenCalled();
    const fetchedUrls = (fetchBytes as unknown as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(
      fetchedUrls.filter(
        (url) =>
          typeof url === 'string' &&
          url.startsWith('https://mangalivre.to/manga/'),
      ),
    ).toHaveLength(25);
    expect(fetchedUrls).not.toContain(missingWorkUrl);
    expect(fetchedUrls).not.toContain(workUrlFor(completeSlugs[25]!));
  });

  it('counts a configured slug only once when sitemap variants collapse to it', async () => {
    const narutoConfigured: MangalivreSourceDef = {
      slug: 'naruto',
      workUrl: ML_NARUTO_WORK_URL,
      language: 'pt-BR',
    };
    routes.set(PT_LIST_URL, listHtml([], 'pt'));
    routes.set(EN_LIST_URL, listHtml([], 'en'));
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
      failures: [],
    });
    expect(fetchBytes).not.toHaveBeenCalled();

    delete process.env.MANGA_AUTOINGEST_ENABLED;
    process.env.NODE_ENV = 'test';
    expect(await service.run(fetchBytes, [], [])).toEqual({
      imported: 0,
      skipped: 0,
      failures: [],
    });
    expect(fetchBytes).not.toHaveBeenCalled();
  });
});

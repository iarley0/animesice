import sharp from 'sharp';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaService } from '../manga.service';
import { MangaAutoIngestService, type FetchBytes } from './auto-ingest.service';
import { commonsFileUrl, type StaticWorkDef } from './static-source';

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

function listHtml(files: string[], lang: 'pt' | 'en'): Buffer {
  const links = files
    .map(
      (f) =>
        `<a href="https://www.peppercarrot.com/${lang}/webcomic/${f}.html">x</a>`,
    )
    .join('');
  return Buffer.from(`<html>${links}</html>`);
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
      },
      manga: {
        findUnique: jest.fn(async () =>
          mangaExists ? { id: 'manga-1' } : null,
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
    const summary = await service.run(fetchBytes, []);

    expect(summary).toEqual({ imported: 1, skipped: 2, failures: [] });
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
    const [slug, metadata, pages, mangaMetadata] = importSeedChapter.mock
      .calls[0] as unknown[];
    expect(slug).toBe('pepper-and-carrot');
    expect(metadata).toMatchObject({
      number: 5,
      title: 'Episódio 5: Especial',
      language: 'pt-BR',
      sourceUrl: EP5_URL,
    });
    expect((metadata as { license: string }).license).toContain('CC BY 4.0');
    expect(pages).toHaveLength(1);
    expect((pages as Array<{ mime: string }>)[0]!.mime).toBe('image/webp');
    expect(mangaMetadata).toBeUndefined();
  });

  it('passes manga metadata when the work does not exist yet', async () => {
    mangaExists = false;
    await service.run(fetchBytes, []);
    const mangaMetadata = importSeedChapter.mock.calls[0]![3] as {
      slug: string;
    };
    expect(mangaMetadata.slug).toBe('pepper-and-carrot');
  });

  it('falls back to the low-res variant when hi-res is missing', async () => {
    routes.set(EP5_LOW, png);
    failingUrls.add(EP5_HI);
    const summary = await service.run(fetchBytes, []);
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

    const summary = await service.run(fetchBytes, []);

    expect(summary.imported).toBe(1);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('pepper-and-carrot:5:pt-br');
  });

  it('reports an episode page without any page image as failure', async () => {
    routes.set(EP5_URL, episodeHtml('Episódio 5: Especial', []));
    const summary = await service.run(fetchBytes, []);
    expect(summary.imported).toBe(0);
    expect(summary.failures[0]).toContain('nenhuma página');
  });

  it('records a listing failure and continues with the other language', async () => {
    failingUrls.add(PT_LIST_URL);
    const summary = await service.run(fetchBytes, []);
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

    const summary = await service.run(fetchBytes, []);
    expect(summary.imported).toBe(1);
    expect(importSeedChapter).toHaveBeenCalledTimes(1);
  });

  it('counts a null import result as skipped', async () => {
    importResult = null;
    const summary = await service.run(fetchBytes, []);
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
        credits: 'Autor Teste; Wikimedia Commons.',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
        license: 'Domínio público',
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

    const summary = await service.run(fetchBytes, [work]);

    expect(summary).toEqual({ imported: 1, skipped: 0, failures: [] });
    const [slug, metadata] = importSeedChapter.mock.calls[0] as unknown[];
    expect(slug).toBe('obra-teste');
    expect(metadata).toMatchObject({
      number: 1,
      language: 'pt-BR',
      license: 'Domínio público',
    });
  });

  it('does nothing when disabled or in test environment', async () => {
    process.env.MANGA_AUTOINGEST_ENABLED = 'false';
    expect(await service.run(fetchBytes, [])).toEqual({
      imported: 0,
      skipped: 0,
      failures: [],
    });
    expect(fetchBytes).not.toHaveBeenCalled();

    delete process.env.MANGA_AUTOINGEST_ENABLED;
    process.env.NODE_ENV = 'test';
    expect(await service.run(fetchBytes, [])).toEqual({
      imported: 0,
      skipped: 0,
      failures: [],
    });
    expect(fetchBytes).not.toHaveBeenCalled();
  });
});

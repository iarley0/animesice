import {
  access,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { AllowlistEntry } from './allowlist';
import { validateCatalogDir } from './manifest';
import {
  buildCatalog,
  buildChapterMetadata,
  buildMangaMetadata,
  loadPreparedWork,
  planPreparedCatalog,
} from './prep';

async function pngPage(): Promise<Buffer> {
  return sharp({
    create: { width: 24, height: 18, channels: 3, background: '#445566' },
  })
    .png()
    .toBuffer();
}

const entry: AllowlistEntry = {
  id: 'obra-teste',
  adapter: 'local-dir',
  sourceWorkUrl: 'https://example.test/obra',
  license: 'CC-BY-4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  legalBasis: 'CC-BY-4.0',
  credits: 'Equipe de teste',
  language: 'pt-BR',
  enabled: true,
};

describe('prep local-dir (plano dry + build)', () => {
  let root: string;
  let inputDir: string;
  let outDir: string;

  async function writeInput(
    chapters: unknown[],
    pages: Record<string, Buffer>,
    workOverrides: Record<string, unknown> = {},
  ): Promise<void> {
    await mkdir(inputDir, { recursive: true });
    await writeFile(
      join(inputDir, 'prep.json'),
      JSON.stringify({
        work: {
          title: 'Obra Teste',
          synopsis: 'Sinopse de teste',
          status: 'ONGOING',
          ...workOverrides,
        },
        chapters,
      }),
    );
    for (const [name, data] of Object.entries(pages)) {
      await mkdir(join(inputDir, name, '..'), { recursive: true });
      await writeFile(join(inputDir, name), data);
    }
  }

  async function freeInput(): Promise<void> {
    const page = await pngPage();
    await writeInput(
      [
        {
          number: 1,
          title: 'Capítulo Um',
          access: 'FREE',
          pages: ['paginas/p1.png', 'paginas/p2.png'],
        },
        {
          number: 2,
          title: 'Capítulo Dois',
          access: 'FREE',
          pages: ['paginas/p3.png'],
        },
      ],
      {
        'paginas/p1.png': page,
        'paginas/p2.png': page,
        'paginas/p3.png': page,
      },
    );
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'manga-prep-build-'));
    inputDir = join(root, 'input');
    outDir = join(root, 'catalog-out');
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('loadPreparedWork lê prep.json válido', async () => {
    await freeInput();
    const prepared = await loadPreparedWork(inputDir);
    expect(prepared.work.title).toBe('Obra Teste');
    expect(prepared.chapters).toHaveLength(2);
  });

  it('plano dry lista capítulos sem converter nem escrever nada', async () => {
    await freeInput();
    const plan = await planPreparedCatalog(entry, inputDir);
    expect(plan.refusals).toEqual([]);
    expect(plan.chapters).toHaveLength(2);
    expect(plan.chapters[0]).toMatchObject({
      number: 1,
      access: 'FREE',
      pageFiles: 2,
    });
    expect(plan.chapters[0]!.rawBytes).toBeGreaterThan(0);
    await expect(access(outDir)).rejects.toThrow();
  });

  it('plano dry recusa capítulo BLOCKED explicitamente', async () => {
    const page = await pngPage();
    await writeInput(
      [{ number: 1, title: 'Preso', access: 'BLOCKED', pages: ['p1.png'] }],
      { 'p1.png': page },
    );
    const plan = await planPreparedCatalog(entry, inputDir);
    expect(plan.refusals.join('\n')).toContain('BLOCKED');
  });

  it('build publica catálogo válido (assets primeiro, manifesto por último)', async () => {
    await freeInput();
    const result = await buildCatalog({ entry, inputDir, outDir });
    expect(result.entries).toBe(3);
    expect(result.groups).toHaveLength(2);
    await expect(
      access(join(outDir, 'manifest.json')),
    ).resolves.toBeUndefined();
    await expect(
      access(join(outDir, 'assets/obra-teste-ch001/page-01.webp')),
    ).resolves.toBeUndefined();
    const validation = await validateCatalogDir(outDir);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);
  });

  it('build recusa capítulo BLOCKED e não deixa manifesto nem staging', async () => {
    const page = await pngPage();
    await writeInput(
      [
        { number: 1, title: 'Livre', access: 'FREE', pages: ['p1.png'] },
        { number: 2, title: 'Preso', access: 'BLOCKED', pages: ['p2.png'] },
      ],
      { 'p1.png': page, 'p2.png': page },
    );
    await expect(buildCatalog({ entry, inputDir, outDir })).rejects.toThrow(
      /BLOCKED/,
    );
    await expect(access(join(outDir, 'manifest.json'))).rejects.toThrow();
    const leftovers = (await readdir(root)).filter((name) =>
      name.includes('.staging-'),
    );
    expect(leftovers).toEqual([]);
  });

  it('build recusa capítulo UNKNOWN', async () => {
    const page = await pngPage();
    await writeInput(
      [{ number: 1, title: 'Incerto', access: 'UNKNOWN', pages: ['p1.png'] }],
      { 'p1.png': page },
    );
    await expect(buildCatalog({ entry, inputDir, outDir })).rejects.toThrow(
      /UNKNOWN/,
    );
    await expect(access(outDir)).rejects.toThrow();
  });

  it('build honra work.languages e créditos/sourceUrl por capítulo', async () => {
    const page = await pngPage();
    await writeInput(
      [
        {
          number: 3,
          title: 'Capítulo Três',
          label: 'Episode 03',
          access: 'FREE',
          language: 'pt-BR',
          credits: 'Créditos só do capítulo',
          sourceUrl: 'https://example.test/cap3/fontes',
          pages: ['p1.png'],
        },
      ],
      { 'p1.png': page },
      { languages: ['pt-BR', 'en'] },
    );
    const prepared = await loadPreparedWork(inputDir);
    expect(prepared.work.languages).toEqual(['pt-BR', 'en']);
    expect(prepared.chapters[0]!.credits).toBe('Créditos só do capítulo');
    const mangaMetadata = buildMangaMetadata(entry, prepared.work);
    expect(mangaMetadata.languages).toEqual(['pt-BR', 'en']);
    expect(mangaMetadata.credits).toBe(entry.credits);
    expect(mangaMetadata.sourceUrl).toBe(entry.sourceWorkUrl);
    expect(buildChapterMetadata(entry, prepared.chapters[0]!)).toMatchObject({
      credits: 'Créditos só do capítulo',
      sourceUrl: 'https://example.test/cap3/fontes',
    });
    await buildCatalog({ entry, inputDir, outDir });
    const validation = await validateCatalogDir(outDir);
    expect(validation.valid).toBe(true);
  });

  it('work.languages sem o idioma da allowlist é recusado', async () => {
    expect(() =>
      buildMangaMetadata(entry, {
        title: 'Obra Teste',
        synopsis: 'Sinopse de teste',
        status: 'ONGOING',
        languages: ['en'],
      }),
    ).toThrow(/não inclui o idioma da allowlist/);
  });

  it('entrada com mangaSlug publica slug de catálogo distinto do id da allowlist', async () => {
    const page = await pngPage();
    const entryEn: AllowlistEntry = {
      ...entry,
      id: 'obra-teste-en',
      mangaSlug: 'obra-teste',
      language: 'en',
    };
    await writeInput(
      [
        {
          number: 3,
          title: 'Capítulo Três EN',
          access: 'FREE',
          language: 'en',
          pages: ['p1.png'],
        },
      ],
      { 'p1.png': page },
      { languages: ['pt-BR', 'en'] },
    );
    const prepared = await loadPreparedWork(inputDir);
    expect(buildMangaMetadata(entryEn, prepared.work).slug).toBe('obra-teste');
    await buildCatalog({ entry: entryEn, inputDir, outDir });
    const manifest = JSON.parse(
      await readFile(join(outDir, 'manifest.json'), 'utf8'),
    ) as {
      entries: Array<{
        manga: string;
        mangaMetadata: { slug: string };
      }>;
    };
    expect(manifest.entries[0]?.manga).toBe('obra-teste');
    expect(manifest.entries[0]?.mangaMetadata.slug).toBe('obra-teste');
    const validation = await validateCatalogDir(outDir);
    expect(validation.valid).toBe(true);
  });

  it('build recusa destino já existente (nunca sobrescreve)', async () => {
    await freeInput();
    await mkdir(outDir, { recursive: true });
    await expect(buildCatalog({ entry, inputDir, outDir })).rejects.toThrow(
      /já existe/,
    );
  });
});

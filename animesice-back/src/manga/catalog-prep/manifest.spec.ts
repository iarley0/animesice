import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { MangaStatus } from '@prisma/client';
import sharp from 'sharp';
import { convertPageImage } from './convert';
import {
  buildManifestEntries,
  validateCatalogDir,
  type BuiltChapter,
  type Manifest,
} from './manifest';

const mangaMetadata: Record<string, unknown> = {
  slug: 'obra-teste',
  title: 'Obra Teste',
  synopsis: 'Sinopse de teste',
  status: MangaStatus.ONGOING,
  credits: 'Equipe de teste',
  sourceUrl: 'https://example.test/obra',
  license: 'CC-BY-4.0',
};

function chapterMetadata(
  number: number,
  title: string,
): Record<string, unknown> {
  return {
    number,
    title,
    language: 'pt-BR',
    credits: 'Equipe de teste',
    sourceUrl: 'https://example.test/obra',
    license: 'CC-BY-4.0',
  };
}

async function webpPage(): Promise<Buffer> {
  const png = await sharp({
    create: { width: 20, height: 16, channels: 3, background: '#224466' },
  })
    .png()
    .toBuffer();
  const [webp] = await convertPageImage(png);
  return webp!;
}

async function builtChapter(
  number: number,
  title: string,
  pages: Buffer[],
): Promise<BuiltChapter> {
  return {
    slug: 'obra-teste',
    chapterLabel: `00${number} - ${title}`,
    chapterNumber: number,
    title,
    language: 'pt-BR',
    mangaMetadata,
    chapterMetadata: chapterMetadata(number, title),
    pages,
  };
}

describe('buildManifestEntries', () => {
  it('gera entries com sha/bytes pós-conversão e metadados idênticos por grupo', async () => {
    const pages = [await webpPage(), await webpPage()];
    const entries = await buildManifestEntries([
      await builtChapter(1, 'Capítulo Um', pages),
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      manga: 'obra-teste',
      chapterNumber: 1,
      page: 1,
      file: 'assets/obra-teste-ch001/page-01.webp',
      expectedPages: 2,
    });
    expect(entries[0]!.sha256).toBe(
      createHash('sha256').update(pages[0]!).digest('hex'),
    );
    expect(entries[0]!.bytes).toBe(pages[0]!.length);
    expect(entries[1]!.mangaMetadata).toEqual(entries[0]!.mangaMetadata);
    expect(entries[1]!.chapterMetadata).toEqual(entries[0]!.chapterMetadata);
  });

  it('rejeita DTO divergente (slug da obra-metadata != slug do grupo)', async () => {
    const chapter = await builtChapter(1, 'Capítulo Um', [await webpPage()]);
    chapter.mangaMetadata = { ...mangaMetadata, slug: 'outra-obra' };
    await expect(buildManifestEntries([chapter])).rejects.toThrow(
      /divergente do slug/,
    );
  });

  it('rejeita >100 páginas no capítulo', async () => {
    const many = Array.from({ length: 101 }, () => Buffer.from('x'));
    await expect(
      buildManifestEntries([await builtChapter(1, 'Longo', many)]),
    ).rejects.toThrow(/limite 100/);
  });

  it('rejeita mangaMetadata conflitante entre capítulos da mesma obra', async () => {
    const first = await builtChapter(1, 'Um', [await webpPage()]);
    const second = await builtChapter(2, 'Dois', [await webpPage()]);
    second.mangaMetadata = { ...mangaMetadata, title: 'Título Divergente' };
    await expect(buildManifestEntries([first, second])).rejects.toThrow(
      /conflitantes/,
    );
  });
});

describe('validateCatalogDir', () => {
  let root: string;

  async function writeCatalog(
    manifest: Manifest,
    files: Map<string, Buffer>,
  ): Promise<void> {
    await mkdir(root, { recursive: true });
    for (const [file, data] of files) {
      const target = join(root, file);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }
    await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest));
  }

  async function validCatalog(): Promise<{
    manifest: Manifest;
    files: Map<string, Buffer>;
  }> {
    const pages = [await webpPage(), await webpPage()];
    const entries = await buildManifestEntries([
      await builtChapter(1, 'Capítulo Um', pages),
    ]);
    const files = new Map<string, Buffer>();
    entries.forEach((entry, index) => files.set(entry.file, pages[index]!));
    return { manifest: { version: 1, entries }, files };
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'manga-prep-manifest-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('aceita catálogo construído pelo builder', async () => {
    const { manifest, files } = await validCatalog();
    await writeCatalog(manifest, files);
    const result = await validateCatalogDir(root);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.groups).toEqual([
      expect.objectContaining({ key: 'obra-teste/pt-br/1', pages: 2 }),
    ]);
  });

  it('rejeita sha adulterado e bytes declarados divergentes', async () => {
    const { manifest, files } = await validCatalog();
    manifest.entries[0]!.sha256 = '0'.repeat(64);
    await writeCatalog(manifest, files);
    expect((await validateCatalogDir(root)).errors.join('\n')).toContain(
      'integridade inválida',
    );

    const second = await validCatalog();
    second.manifest.entries[0]!.bytes += 1;
    await writeCatalog(second.manifest, second.files);
    expect((await validateCatalogDir(root)).errors.join('\n')).toContain(
      'tamanho divergente',
    );
  });

  it('rejeita arquivo em formato errado (PNG no lugar de WebP, sha consistente)', async () => {
    const { manifest, files } = await validCatalog();
    const png = await sharp({
      create: { width: 20, height: 16, channels: 3, background: '#224466' },
    })
      .png()
      .toBuffer();
    const file = manifest.entries[0]!.file;
    files.set(file, png);
    manifest.entries[0]!.bytes = png.length;
    manifest.entries[0]!.sha256 = createHash('sha256')
      .update(png)
      .digest('hex');
    await writeCatalog(manifest, files);
    const result = await validateCatalogDir(root);
    expect(result.valid).toBe(false);
    expect(result.errors.join('\n')).toContain('integridade inválida');
  });

  it('rejeita contagem de páginas divergente do expectedPages', async () => {
    const { manifest, files } = await validCatalog();
    for (const entry of manifest.entries) entry.expectedPages = 3;
    await writeCatalog(manifest, files);
    expect((await validateCatalogDir(root)).errors.join('\n')).toContain(
      'ordem/quantidade de páginas',
    );
  });

  it('rejeita arquivo ausente e manifesto sem entries', async () => {
    const { manifest, files } = await validCatalog();
    files.delete(manifest.entries[0]!.file);
    await writeCatalog(manifest, files);
    expect((await validateCatalogDir(root)).errors.join('\n')).toContain(
      'Asset não encontrado',
    );

    await writeCatalog({ version: 1, entries: [] }, new Map());
    expect((await validateCatalogDir(root)).errors.join('\n')).toContain(
      'sem entries',
    );
  });

  it('rejeita manifesto ausente sem lançar', async () => {
    const result = await validateCatalogDir(root);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('lê o manifesto como texto para conferência manual de estrutura', async () => {
    const { manifest, files } = await validCatalog();
    await writeCatalog(manifest, files);
    const raw = JSON.parse(
      await readFile(join(root, 'manifest.json'), 'utf8'),
    ) as Manifest;
    expect(raw.version).toBe(1);
    expect(raw.entries).toHaveLength(2);
  });
});

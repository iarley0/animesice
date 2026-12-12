import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '@/prisma/prisma.service';
import { ChapterImportDto, MangaAdminDto } from './manga.dto';
import {
  MangaService,
  type ChapterMetadata,
  type MangaMetadata,
} from './manga.service';

const MAX_MANIFEST_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 100;
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_CHAPTER_BYTES = 40 * 1024 * 1024;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANG_RE = /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

interface ManifestEntry {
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
  mangaMetadata?: unknown;
  chapterMetadata?: unknown;
}

interface LoadedCatalog {
  root: string;
  manifestReal: string;
  groups: Map<string, ManifestEntry[]>;
}

export interface MangaSeedSummary {
  imported: number;
  skipped: number;
  failures: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWithinRoot(root: string, target: string): boolean {
  const rel = relative(root, target);
  return (
    rel !== '' &&
    rel !== '..' &&
    !rel.startsWith(`..${sep}`) &&
    !isAbsolute(rel)
  );
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(b)) return false;
    const objA = a as Record<string, unknown>;
    const objB = b as Record<string, unknown>;
    const keysA = Object.keys(objA).filter((key) => objA[key] !== undefined);
    const keysB = Object.keys(objB).filter((key) => objB[key] !== undefined);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(objB, key) &&
        deepEqual(objA[key], objB[key]),
    );
  }
  return false;
}

async function validateDto<T extends object>(
  cls: new () => T,
  raw: unknown,
  label: string,
): Promise<T> {
  if (!isPlainObject(raw)) {
    throw new Error(`${label} inválido`);
  }
  const instance = plainToInstance(cls, raw);
  const errors = await validate(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    const props = errors.map((err) => err.property).join(', ');
    throw new Error(`${label} inválido (${props})`);
  }
  return instance;
}

@Injectable()
export class MangaSeedService {
  constructor(
    private readonly manga: MangaService,
    private readonly prisma: PrismaService,
  ) {}

  private async resolveExistingInsideRoot(
    root: string,
    candidate: string,
    outsideMessage: string,
    missingMessage: string,
  ): Promise<string> {
    if (!isWithinRoot(root, candidate)) {
      throw new Error(outsideMessage);
    }
    let resolved: string;
    try {
      resolved = await realpath(candidate);
    } catch {
      const linkStat = await lstat(candidate).catch(() => null);
      if (linkStat?.isSymbolicLink()) {
        throw new Error(outsideMessage);
      }
      throw new Error(missingMessage);
    }
    if (!isWithinRoot(root, resolved)) {
      throw new Error(outsideMessage);
    }
    return resolved;
  }

  private async loadCatalog(catalogDir: string): Promise<LoadedCatalog> {
    const dirStat = await stat(catalogDir);
    if (!dirStat.isDirectory()) {
      throw new Error('Diretório do catálogo inválido');
    }
    const root = await realpath(catalogDir);
    const manifestCandidate = resolve(root, 'manifest.json');
    const manifestReal = await this.resolveExistingInsideRoot(
      root,
      manifestCandidate,
      'Manifesto fora do catálogo',
      'Manifesto não encontrado',
    );
    const manifestStat = await stat(manifestReal);
    if (!manifestStat.isFile() || manifestStat.size > MAX_MANIFEST_BYTES) {
      throw new Error('Manifesto inválido');
    }

    const parsed: unknown = JSON.parse(await readFile(manifestReal, 'utf8'));
    if (
      !isPlainObject(parsed) ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.entries)
    ) {
      throw new Error('Manifesto inválido');
    }

    const groups = new Map<string, ManifestEntry[]>();
    for (const rawEntry of parsed.entries) {
      if (!isPlainObject(rawEntry)) {
        throw new Error('Registro inválido no manifesto');
      }
      const manga = rawEntry.manga;
      const language = rawEntry.language;
      const chapterNumber = rawEntry.chapterNumber;
      if (
        typeof manga !== 'string' ||
        !manga.trim() ||
        typeof language !== 'string' ||
        !language.trim() ||
        typeof chapterNumber !== 'number' ||
        !Number.isFinite(chapterNumber)
      ) {
        throw new Error('Registro inválido no manifesto');
      }
      const key = `${manga}/${language.trim().toLowerCase()}/${String(Number(chapterNumber))}`;
      const entry: ManifestEntry = {
        manga,
        chapter: rawEntry.chapter as string,
        chapterNumber,
        title: rawEntry.title as string,
        language,
        page: rawEntry.page as number,
        file: rawEntry.file as string,
        bytes: rawEntry.bytes as number,
        sha256: rawEntry.sha256 as string,
        ...(rawEntry.expectedPages !== undefined
          ? { expectedPages: rawEntry.expectedPages as number }
          : {}),
        ...(rawEntry.mangaMetadata !== undefined
          ? { mangaMetadata: rawEntry.mangaMetadata }
          : {}),
        ...(rawEntry.chapterMetadata !== undefined
          ? { chapterMetadata: rawEntry.chapterMetadata }
          : {}),
      };
      const existing = groups.get(key);
      if (existing) {
        existing.push(entry);
      } else {
        groups.set(key, [entry]);
      }
    }

    return { root, manifestReal, groups };
  }

  private validateRecordFields(entry: ManifestEntry): void {
    if (
      !SLUG_RE.test(entry.manga) ||
      entry.manga.length > 120 ||
      typeof entry.chapter !== 'string' ||
      !entry.chapter.trim() ||
      entry.chapter.length > 200 ||
      typeof entry.title !== 'string' ||
      !entry.title.trim() ||
      entry.title.length > 200 ||
      !LANG_RE.test(entry.language) ||
      entry.language.length > 35 ||
      !Number.isFinite(entry.chapterNumber) ||
      entry.chapterNumber < 0 ||
      !Number.isInteger(entry.page) ||
      entry.page < 1 ||
      entry.page > MAX_PAGES ||
      !Number.isInteger(entry.bytes) ||
      entry.bytes < 1 ||
      entry.bytes > MAX_PAGE_BYTES ||
      typeof entry.sha256 !== 'string' ||
      !SHA256_RE.test(entry.sha256) ||
      typeof entry.file !== 'string' ||
      !entry.file.trim() ||
      entry.file.includes('\0') ||
      entry.file.includes('\\') ||
      isAbsolute(entry.file) ||
      (entry.expectedPages !== undefined &&
        (!Number.isInteger(entry.expectedPages) ||
          entry.expectedPages < 1 ||
          entry.expectedPages > MAX_PAGES))
    ) {
      throw new Error('Registro inválido no manifesto');
    }
  }

  private async validateChapterMetadata(
    first: ManifestEntry,
  ): Promise<{ chapterMeta: ChapterMetadata; mangaMeta?: MangaMetadata }> {
    if (
      !isPlainObject(first.chapterMetadata) ||
      typeof first.chapterMetadata.number !== 'number' ||
      !Number.isFinite(first.chapterMetadata.number)
    ) {
      throw new Error('chapterMetadata inválido');
    }
    const chapterMeta = await validateDto(
      ChapterImportDto,
      first.chapterMetadata,
      'chapterMetadata',
    );
    if (
      chapterMeta.number !== first.chapterNumber ||
      chapterMeta.language.trim().toLowerCase() !==
        first.language.trim().toLowerCase()
    ) {
      throw new Error('chapterMetadata divergente do registro');
    }

    let mangaMeta: MangaMetadata | undefined;
    if (first.mangaMetadata !== undefined) {
      const dto = await validateDto(
        MangaAdminDto,
        first.mangaMetadata,
        'mangaMetadata',
      );
      if (dto.slug !== first.manga) {
        throw new Error('mangaMetadata divergente do slug');
      }
      mangaMeta = dto;
    }

    return { chapterMeta, mangaMeta };
  }

  private async readAndVerifyPages(
    root: string,
    manifestReal: string,
    pages: ManifestEntry[],
  ): Promise<Array<{ buffer: Buffer; mime: string }>> {
    const resolvedAssets: Array<{ entry: ManifestEntry; path: string }> = [];
    let actualTotalBytes = 0;

    for (const page of pages) {
      const candidate = resolve(root, page.file);
      const realAsset = await this.resolveExistingInsideRoot(
        root,
        candidate,
        `Asset fora do catálogo: ${page.file}`,
        `Asset não encontrado: ${page.file}`,
      );
      if (realAsset === manifestReal) {
        throw new Error(`Asset inválido: ${page.file}`);
      }
      const assetStat = await stat(realAsset);
      if (!assetStat.isFile()) {
        throw new Error(`Asset inválido: ${page.file}`);
      }
      if (
        assetStat.size < 1 ||
        assetStat.size > MAX_PAGE_BYTES ||
        assetStat.size !== page.bytes
      ) {
        throw new Error(`Tamanho inválido: ${page.file}`);
      }
      actualTotalBytes += assetStat.size;
      if (actualTotalBytes > MAX_CHAPTER_BYTES) {
        throw new Error('Capítulo excede o limite de tamanho');
      }
      resolvedAssets.push({ entry: page, path: realAsset });
    }

    const decoded: Array<{ buffer: Buffer; mime: string }> = [];
    for (const asset of resolvedAssets) {
      const buffer = await readFile(asset.path);
      if (buffer.length !== asset.entry.bytes) {
        throw new Error(`Tamanho inválido: ${asset.entry.file}`);
      }
      if (
        createHash('sha256').update(buffer).digest('hex') !==
          asset.entry.sha256 ||
        buffer.length < 12 ||
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
      ) {
        throw new Error(`Integridade inválida: ${asset.entry.file}`);
      }
      decoded.push({ buffer, mime: 'image/webp' });
    }
    return decoded;
  }

  async run(): Promise<MangaSeedSummary> {
    const candidateDirs = [resolve(__dirname, 'catalog')];
    const extraDir = process.env.MANGA_CATALOG_DIR?.trim();
    if (extraDir) {
      candidateDirs.push(resolve(extraDir));
    }

    const catalogs: LoadedCatalog[] = [];
    const seenRoots = new Set<string>();
    let imported = 0;
    let skipped = 0;
    const failures: string[] = [];
    for (const [index, dir] of candidateDirs.entries()) {
      try {
        const catalog = await this.loadCatalog(dir);
        if (seenRoots.has(catalog.root)) continue;
        seenRoots.add(catalog.root);
        catalogs.push(catalog);
      } catch {
        const label = index === 0 ? 'embarcado' : 'opcional';
        failures.push(`Catálogo ${label} inválido ou indisponível.`);
      }
    }

    for (const catalog of catalogs) {
      const seenMangaMeta = new Map<string, unknown>();

      for (const [key, records] of catalog.groups) {
        try {
          for (const record of records) {
            this.validateRecordFields(record);
          }

          const first = records[0]!;
          if (
            records.some(
              (record) =>
                record.manga !== first.manga ||
                record.title !== first.title ||
                record.chapter !== first.chapter ||
                record.language !== first.language ||
                record.expectedPages !== first.expectedPages ||
                !deepEqual(record.mangaMetadata, first.mangaMetadata) ||
                !deepEqual(record.chapterMetadata, first.chapterMetadata),
            )
          ) {
            throw new Error('Metadados conflitantes');
          }

          const { chapterMeta, mangaMeta } =
            await this.validateChapterMetadata(first);

          if (first.mangaMetadata !== undefined) {
            const prevMangaMeta = seenMangaMeta.get(first.manga);
            if (
              prevMangaMeta !== undefined &&
              !deepEqual(prevMangaMeta, first.mangaMetadata)
            ) {
              throw new Error('Metadados da obra conflitantes no manifesto');
            }
            seenMangaMeta.set(first.manga, first.mangaMetadata);
          }

          const pages = [...records].sort((a, b) => a.page - b.page);
          if (pages.length > MAX_PAGES) {
            throw new Error('Limite de páginas excedido');
          }
          const expected = first.expectedPages ?? pages.length;
          if (
            pages.length !== expected ||
            pages.some((page, index) => page.page !== index + 1)
          ) {
            throw new Error('Ordem/quantidade de páginas inválida');
          }

          const declaredTotalBytes = pages.reduce(
            (sum, page) => sum + page.bytes,
            0,
          );
          if (declaredTotalBytes > MAX_CHAPTER_BYTES) {
            throw new Error('Capítulo excede o limite de tamanho');
          }

          const chapterId = `${first.manga}:${String(Number(first.chapterNumber))}:${first.language.trim().toLowerCase()}`;
          const [existingManga, existingChapter] = await Promise.all([
            this.prisma.manga.findUnique({
              where: { slug: first.manga },
              select: { id: true, enabled: true },
            }),
            this.prisma.mangaChapter.findUnique({
              where: { id: chapterId },
              select: { id: true },
            }),
          ]);
          if (existingChapter || (existingManga && !existingManga.enabled)) {
            skipped++;
            continue;
          }
          if (!existingManga && !mangaMeta) {
            throw new Error(`Metadados da obra ausentes para ${first.manga}`);
          }

          const decoded = await this.readAndVerifyPages(
            catalog.root,
            catalog.manifestReal,
            pages,
          );
          const created = await this.manga.importSeedChapter(
            first.manga,
            chapterMeta,
            decoded,
            mangaMeta,
          );
          if (created) imported++;
          else skipped++;
        } catch (error) {
          failures.push(
            `${key}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }

    return { imported, skipped, failures };
  }
}

import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChapterImportDto, MangaAdminDto } from '../manga.dto';
import { validateImage } from '../manga-image';
import {
  MAX_CHAPTER_BYTES,
  MAX_DIMENSION,
  MAX_MANIFEST_BYTES,
  MAX_PAGE_BYTES,
  MAX_PAGES,
  MAX_PIXELS,
} from './types';

// Builder + validador do manifesto v1. O validador espelha item a item as
// checagens do seed em runtime (MangaSeedService: campos por registro,
// igualdade de grupo, DTOs via class-validator, ordem/contagem de páginas,
// limites, caminho dentro do catálogo, sha256/bytes pós-conversão, RIFF/
// WEBP) mais validateImage (dimensões/frames via decode completo). As DTOs
// do runtime são importadas diretamente — sem cópia de regras e sem ciclo
// (manga.dto não importa catalog-prep).

export interface ManifestEntry {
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
}

export interface Manifest {
  version: 1;
  entries: ManifestEntry[];
}

export interface BuiltChapter {
  slug: string;
  chapterLabel: string;
  chapterNumber: number;
  title: string;
  language: string;
  mangaMetadata: Record<string, unknown>;
  chapterMetadata: Record<string, unknown>;
  /** Buffers WebP já convertidos (pós-fatiamento), em ordem de leitura. */
  pages: Buffer[];
}

export interface CatalogValidation {
  valid: boolean;
  errors: string[];
  groups: Array<{ key: string; pages: number; bytes: number }>;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANG_RE = /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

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

export async function validateMangaMetadata(
  raw: Record<string, unknown>,
  slug: string,
): Promise<MangaAdminDto> {
  const dto = await validateDto(MangaAdminDto, raw, 'mangaMetadata');
  if (dto.slug !== slug) {
    throw new Error('mangaMetadata divergente do slug');
  }
  return dto;
}

export async function validateChapterMetadata(
  raw: Record<string, unknown>,
  chapterNumber: number,
  language: string,
): Promise<ChapterImportDto> {
  const dto = await validateDto(ChapterImportDto, raw, 'chapterMetadata');
  if (
    dto.number !== chapterNumber ||
    dto.language.trim().toLowerCase() !== language.trim().toLowerCase()
  ) {
    throw new Error('chapterMetadata divergente do registro');
  }
  return dto;
}

function pageFileName(
  slug: string,
  chapterNumber: number,
  page: number,
): string {
  const chapterTag = String(chapterNumber).padStart(3, '0');
  const pageTag = String(page).padStart(2, '0');
  return `assets/${slug}-ch${chapterTag}/page-${pageTag}.webp`;
}

/**
 * Monta as entries do manifesto a partir de capítulos já convertidos.
 * `bytes`/`sha256` são sempre pós-conversão; `mangaMetadata` e
 * `chapterMetadata` são idênticos por grupo (mesmo objeto serializado em
 * todas as páginas). Valida as DTOs antes de devolver qualquer entry.
 */
export async function buildManifestEntries(
  chapters: BuiltChapter[],
): Promise<ManifestEntry[]> {
  const entries: ManifestEntry[] = [];
  const seenMangaMeta = new Map<string, unknown>();
  for (const chapter of chapters) {
    if (chapter.pages.length === 0 || chapter.pages.length > MAX_PAGES) {
      throw new Error(
        `Capítulo ${chapter.chapterNumber} com ${chapter.pages.length} páginas (limite ${MAX_PAGES})`,
      );
    }
    await validateMangaMetadata(chapter.mangaMetadata, chapter.slug);
    await validateChapterMetadata(
      chapter.chapterMetadata,
      chapter.chapterNumber,
      chapter.language,
    );
    const prevMangaMeta = seenMangaMeta.get(chapter.slug);
    if (
      prevMangaMeta !== undefined &&
      !deepEqual(prevMangaMeta, chapter.mangaMetadata)
    ) {
      throw new Error('Metadados da obra conflitantes no manifesto');
    }
    seenMangaMeta.set(chapter.slug, chapter.mangaMetadata);

    const totalBytes = chapter.pages.reduce(
      (sum, page) => sum + page.length,
      0,
    );
    if (totalBytes > MAX_CHAPTER_BYTES) {
      throw new Error('Capítulo excede o limite de tamanho');
    }
    chapter.pages.forEach((page, index) => {
      if (page.length < 1 || page.length > MAX_PAGE_BYTES) {
        throw new Error('Página excede o limite de tamanho');
      }
      entries.push({
        manga: chapter.slug,
        chapter: chapter.chapterLabel,
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        language: chapter.language,
        page: index + 1,
        file: pageFileName(chapter.slug, chapter.chapterNumber, index + 1),
        bytes: page.length,
        sha256: createHash('sha256').update(page).digest('hex'),
        expectedPages: chapter.pages.length,
        mangaMetadata: chapter.mangaMetadata,
        chapterMetadata: chapter.chapterMetadata,
      });
    });
  }
  return entries;
}

interface RawEntry {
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

function validateRecordFields(
  entry: RawEntry,
  errors: string[],
  key: string,
): void {
  const bad = (what: string) =>
    errors.push(`${key} página ${entry.page}: ${what} inválido`);
  if (!SLUG_RE.test(entry.manga) || entry.manga.length > 120) bad('manga');
  if (
    typeof entry.chapter !== 'string' ||
    !entry.chapter.trim() ||
    entry.chapter.length > 200
  )
    bad('chapter');
  if (
    typeof entry.title !== 'string' ||
    !entry.title.trim() ||
    entry.title.length > 200
  )
    bad('title');
  if (!LANG_RE.test(entry.language) || entry.language.length > 35)
    bad('language');
  if (!Number.isFinite(entry.chapterNumber) || entry.chapterNumber < 0)
    bad('chapterNumber');
  if (!Number.isInteger(entry.page) || entry.page < 1 || entry.page > MAX_PAGES)
    bad('page');
  if (
    !Number.isInteger(entry.bytes) ||
    entry.bytes < 1 ||
    entry.bytes > MAX_PAGE_BYTES
  )
    bad('bytes');
  if (typeof entry.sha256 !== 'string' || !SHA256_RE.test(entry.sha256))
    bad('sha256');
  if (
    typeof entry.file !== 'string' ||
    !entry.file.trim() ||
    entry.file.includes('\0') ||
    entry.file.includes('\\') ||
    isAbsolute(entry.file)
  ) {
    bad('file');
  }
  if (
    entry.expectedPages !== undefined &&
    (!Number.isInteger(entry.expectedPages) ||
      entry.expectedPages < 1 ||
      entry.expectedPages > MAX_PAGES)
  ) {
    bad('expectedPages');
  }
}

async function resolveInsideRoot(
  root: string,
  candidate: string,
  errors: string[],
  label: string,
): Promise<string | null> {
  if (!isWithinRoot(root, candidate)) {
    errors.push(`Fora do catálogo: ${label}`);
    return null;
  }
  try {
    const resolved = await realpath(candidate);
    if (!isWithinRoot(root, resolved)) {
      errors.push(`Fora do catálogo: ${label}`);
      return null;
    }
    return resolved;
  } catch {
    const linkStat = await lstat(candidate).catch(() => null);
    errors.push(
      linkStat?.isSymbolicLink()
        ? `Fora do catálogo: ${label}`
        : `Asset não encontrado: ${label}`,
    );
    return null;
  }
}

/**
 * Valida um catálogo em disco espelhando MangaSeedService + validateImage.
 * Nunca lança para catálogo inválido: acumula erros e devolve
 * `{ valid: false, errors }` para a CLI sair com código != 0.
 */
export async function validateCatalogDir(
  catalogDir: string,
): Promise<CatalogValidation> {
  const errors: string[] = [];
  const groups: CatalogValidation['groups'] = [];
  let root: string;
  let manifestReal: string;
  let parsed: unknown;
  try {
    const dirStat = await stat(catalogDir);
    if (!dirStat.isDirectory())
      throw new Error('Diretório do catálogo inválido');
    root = await realpath(catalogDir);
    const resolvedManifest = await resolveInsideRoot(
      root,
      resolve(root, 'manifest.json'),
      errors,
      'manifest.json',
    );
    if (!resolvedManifest) {
      return { valid: false, errors, groups };
    }
    manifestReal = resolvedManifest;
    const manifestStat = await stat(manifestReal);
    if (!manifestStat.isFile() || manifestStat.size > MAX_MANIFEST_BYTES) {
      throw new Error('Manifesto inválido');
    }
    parsed = JSON.parse(await readFile(manifestReal, 'utf8')) as unknown;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return { valid: false, errors, groups };
  }

  if (
    !isPlainObject(parsed) ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.entries)
  ) {
    errors.push('Manifesto inválido (esperado {version:1, entries:[...]})');
    return { valid: false, errors, groups };
  }
  const rawEntries: unknown[] = parsed.entries as unknown[];
  if (rawEntries.length === 0) {
    errors.push('Manifesto sem entries');
    return { valid: false, errors, groups };
  }

  const byGroup = new Map<string, RawEntry[]>();
  for (const rawEntry of rawEntries) {
    if (!isPlainObject(rawEntry)) {
      errors.push('Registro inválido no manifesto');
      continue;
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
      errors.push('Registro inválido no manifesto');
      continue;
    }
    const key = `${manga}/${language.trim().toLowerCase()}/${String(Number(chapterNumber))}`;
    const entry: RawEntry = {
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
    const existing = byGroup.get(key);
    if (existing) existing.push(entry);
    else byGroup.set(key, [entry]);
  }

  const seenMangaMeta = new Map<string, unknown>();
  for (const [key, records] of byGroup) {
    for (const record of records) {
      validateRecordFields(record, errors, key);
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
      errors.push(`${key}: metadados conflitantes no grupo`);
    }

    if (!isPlainObject(first.chapterMetadata)) {
      errors.push(`${key}: chapterMetadata inválido`);
    } else {
      try {
        await validateChapterMetadata(
          first.chapterMetadata,
          first.chapterNumber,
          first.language,
        );
      } catch (error) {
        errors.push(
          `${key}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (first.mangaMetadata !== undefined) {
      if (!isPlainObject(first.mangaMetadata)) {
        errors.push(`${key}: mangaMetadata inválido`);
      } else {
        try {
          await validateMangaMetadata(first.mangaMetadata, first.manga);
        } catch (error) {
          errors.push(
            `${key}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      const prev = seenMangaMeta.get(first.manga);
      if (prev !== undefined && !deepEqual(prev, first.mangaMetadata)) {
        errors.push(
          `${key}: mangaMetadata conflitante entre grupos da mesma obra`,
        );
      }
      seenMangaMeta.set(first.manga, first.mangaMetadata);
    }

    const pages = [...records].sort((a, b) => a.page - b.page);
    if (pages.length > MAX_PAGES) {
      errors.push(`${key}: limite de páginas excedido`);
    }
    const expected = first.expectedPages ?? pages.length;
    if (
      pages.length !== expected ||
      pages.some((page, index) => page.page !== index + 1)
    ) {
      errors.push(`${key}: ordem/quantidade de páginas inválida`);
    }
    const declaredBytes = pages.reduce((sum, page) => sum + page.bytes, 0);
    if (declaredBytes > MAX_CHAPTER_BYTES) {
      errors.push(`${key}: capítulo excede o limite de tamanho`);
    }

    let actualTotal = 0;
    for (const page of pages) {
      if (typeof page.file !== 'string' || !page.file.trim()) continue;
      const candidate = resolve(root, page.file);
      const realAsset = await resolveInsideRoot(
        root,
        candidate,
        errors,
        page.file,
      );
      if (!realAsset) continue;
      if (realAsset === manifestReal) {
        errors.push(`${key} página ${page.page}: asset é o manifesto`);
        continue;
      }
      const assetStat = await stat(realAsset).catch(() => null);
      if (!assetStat?.isFile()) {
        errors.push(`${key} página ${page.page}: asset inválido: ${page.file}`);
        continue;
      }
      if (
        assetStat.size < 1 ||
        assetStat.size > MAX_PAGE_BYTES ||
        assetStat.size !== page.bytes
      ) {
        errors.push(
          `${key} página ${page.page}: tamanho divergente: ${page.file}`,
        );
      }
      actualTotal += assetStat.size;
      if (actualTotal > MAX_CHAPTER_BYTES) {
        errors.push(`${key}: capítulo excede o limite de tamanho`);
      }
      const buffer = await readFile(realAsset);
      if (buffer.length !== page.bytes) {
        errors.push(
          `${key} página ${page.page}: bytes divergentes: ${page.file}`,
        );
        continue;
      }
      if (
        createHash('sha256').update(buffer).digest('hex') !== page.sha256 ||
        buffer.length < 12 ||
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
      ) {
        errors.push(
          `${key} página ${page.page}: integridade inválida: ${page.file}`,
        );
        continue;
      }
      try {
        const dims = await validateImage(buffer, 'image/webp');
        if (
          dims.width > MAX_DIMENSION ||
          dims.height > MAX_DIMENSION ||
          dims.width * dims.height > MAX_PIXELS
        ) {
          errors.push(`${key} página ${page.page}: dimensões fora dos limites`);
        }
      } catch {
        errors.push(
          `${key} página ${page.page}: imagem inválida ou animada: ${page.file}`,
        );
      }
    }
    groups.push({ key, pages: pages.length, bytes: declaredBytes });
  }

  return { valid: errors.length === 0, errors, groups };
}

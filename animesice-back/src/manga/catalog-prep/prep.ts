import {
  access,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { catalogSlug, type AllowlistEntry } from './allowlist';
import { convertPageImage } from './convert';
import {
  buildManifestEntries,
  validateCatalogDir,
  validateChapterMetadata,
  validateMangaMetadata,
  type BuiltChapter,
  type Manifest,
} from './manifest';
import { MAX_CHAPTER_BYTES, MAX_PAGES } from './types';

// Caminho genérico de entrada preparada (único build suportado neste ciclo):
// o operador monta localmente um diretório com prep.json + arquivos de página
// crus; o prep converte para WebP, escreve os assets num diretório de staging
// e só então publica manifest.json (tmp + rename atômico) e move o staging
// para o destino. Falha em qualquer etapa remove o staging — nenhum
// manifest.json parcial aparece no destino. O adaptador de rede (Fliptru) é
// Cycle 3: aqui ele só existe como parser/interface (fliptru.ts).
//
// prep.json:
// {
//   "work": { "title": "...", "synopsis": "...", "status": "ONGOING",
//             "author"?: "...", "artist"?: "...", "genres"?: ["..."],
//             "alternativeTitles"?: ["..."], "languages"?: ["pt-BR", ...] },
//   "chapters": [
//     { "number": 1, "title": "...", "label"?: "001 - ...",
//       "language"?: "pt-BR", "pages": ["paginas/pag-01.png", ...] }
//   ]
// }
// Slug de catálogo (`mangaSlug` da entrada, padrão: o `id`) e idioma vêm da
// allowlist. Exceção: `work.languages` lista todos os idiomas do catálogo,
// necessário quando um prep parcial alimenta uma obra com vários idiomas.

const MAX_RAW_FILE_BYTES = 64 * 1024 * 1024;

export interface PreparedWorkMeta {
  title: string;
  synopsis: string;
  status: string;
  author?: string;
  artist?: string;
  genres?: string[];
  alternativeTitles?: string[];
  languages?: string[];
}

export interface PreparedChapterInput {
  number: number;
  title: string;
  label?: string;
  language?: string;
  pages: string[];
}

export interface PreparedWorkFile {
  work: PreparedWorkMeta;
  chapters: PreparedChapterInput[];
}

export interface DryChapterPlan {
  number: number;
  title: string;
  language: string;
  pageFiles: number;
  rawBytes: number;
}

export interface DryPlan {
  slug: string;
  adapter: string;
  chapters: DryChapterPlan[];
  refusals: string[];
}

export interface BuildCatalogResult {
  outDir: string;
  entries: number;
  groups: Array<{ key: string; pages: number; bytes: number }>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalStringList(
  raw: Record<string, unknown>,
  field: string,
): string[] | undefined {
  const value = raw[field];
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(
      `prep.json inválido: work.${field} deve ser array de strings`,
    );
  }
  return value as string[];
}

function optionalString(
  raw: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = raw[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new Error(`prep.json inválido: work.${field} deve ser string`);
  }
  return value;
}

function requiredString(
  raw: Record<string, unknown>,
  key: string,
  label: string = key,
): string {
  const value = raw[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`prep.json inválido: ${label} vazio ou ausente`);
  }
  return value;
}

export async function loadPreparedWork(
  inputDir: string,
): Promise<PreparedWorkFile> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      await readFile(join(inputDir, 'prep.json'), 'utf8'),
    ) as unknown;
  } catch {
    throw new Error(`prep.json ilegível ou ausente em ${inputDir}`);
  }
  if (
    !isPlainObject(parsed) ||
    !isPlainObject(parsed.work) ||
    !Array.isArray(parsed.chapters)
  ) {
    throw new Error(
      'prep.json inválido (esperado {work:{...}, chapters:[...]})',
    );
  }
  const workRaw = parsed.work;
  const work: PreparedWorkMeta = {
    title: requiredString(workRaw, 'title', 'work.title'),
    synopsis: requiredString(workRaw, 'synopsis', 'work.synopsis'),
    status: requiredString(workRaw, 'status', 'work.status'),
    ...(optionalString(workRaw, 'author') !== undefined
      ? { author: optionalString(workRaw, 'author') }
      : {}),
    ...(optionalString(workRaw, 'artist') !== undefined
      ? { artist: optionalString(workRaw, 'artist') }
      : {}),
    ...(optionalStringList(workRaw, 'genres') !== undefined
      ? { genres: optionalStringList(workRaw, 'genres') }
      : {}),
    ...(optionalStringList(workRaw, 'alternativeTitles') !== undefined
      ? { alternativeTitles: optionalStringList(workRaw, 'alternativeTitles') }
      : {}),
    ...(optionalStringList(workRaw, 'languages') !== undefined
      ? { languages: optionalStringList(workRaw, 'languages') }
      : {}),
  };
  if (parsed.chapters.length === 0) {
    throw new Error('prep.json inválido: chapters vazio');
  }
  const chapters = parsed.chapters.map((rawChapter: unknown, index: number) => {
    if (!isPlainObject(rawChapter)) {
      throw new Error(`prep.json inválido: chapters[${index}] não é objeto`);
    }
    const number = rawChapter.number;
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) {
      throw new Error(`prep.json inválido: chapters[${index}].number`);
    }
    const pages = rawChapter.pages;
    if (
      !Array.isArray(pages) ||
      pages.length === 0 ||
      pages.some((page) => typeof page !== 'string' || !page.trim())
    ) {
      throw new Error(
        `prep.json inválido: chapters[${index}].pages vazio ou inválido`,
      );
    }
    return {
      number,
      title: requiredString(rawChapter, 'title', `chapters[${index}].title`),
      ...(typeof rawChapter.label === 'string'
        ? { label: rawChapter.label }
        : {}),
      ...(typeof rawChapter.language === 'string'
        ? { language: rawChapter.language }
        : {}),
      pages: pages as string[],
    } satisfies PreparedChapterInput;
  });
  return { work, chapters };
}

export function buildMangaMetadata(
  entry: AllowlistEntry,
  work: PreparedWorkMeta,
): Record<string, unknown> {
  if (
    work.languages !== undefined &&
    !work.languages.includes(entry.language)
  ) {
    throw new Error(
      `prep.json inválido: work.languages ${JSON.stringify(work.languages)} não inclui o idioma da allowlist ${entry.language}`,
    );
  }
  return {
    slug: catalogSlug(entry),
    title: work.title,
    ...(work.alternativeTitles !== undefined
      ? { alternativeTitles: work.alternativeTitles }
      : {}),
    synopsis: work.synopsis,
    ...(work.author !== undefined ? { author: work.author } : {}),
    ...(work.artist !== undefined ? { artist: work.artist } : {}),
    ...(work.genres !== undefined ? { genres: work.genres } : {}),
    languages: work.languages ?? [entry.language],
    status: work.status,
  };
}

export function chapterLabel(chapter: PreparedChapterInput): string {
  return (
    chapter.label ??
    `${String(chapter.number).padStart(3, '0')} - ${chapter.title}`
  );
}

export function buildChapterMetadata(
  entry: AllowlistEntry,
  chapter: PreparedChapterInput,
): Record<string, unknown> {
  return {
    number: chapter.number,
    title: chapter.title,
    language: entry.language,
  };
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

async function resolveInputFile(
  inputRoot: string,
  relPath: string,
): Promise<string> {
  if (
    !relPath.trim() ||
    relPath.includes('\0') ||
    relPath.includes('\\') ||
    isAbsolute(relPath)
  ) {
    throw new Error(`Arquivo de entrada inválido: ${relPath}`);
  }
  const candidate = resolve(inputRoot, relPath);
  if (!isWithinRoot(inputRoot, candidate)) {
    throw new Error(`Arquivo de entrada fora do diretório: ${relPath}`);
  }
  let resolved: string;
  try {
    resolved = await realpath(candidate);
  } catch {
    throw new Error(`Arquivo de entrada não encontrado: ${relPath}`);
  }
  if (!isWithinRoot(inputRoot, resolved)) {
    throw new Error(`Arquivo de entrada fora do diretório: ${relPath}`);
  }
  return resolved;
}

async function statInputFile(
  inputRoot: string,
  relPath: string,
): Promise<{ path: string; bytes: number }> {
  const path = await resolveInputFile(inputRoot, relPath);
  const fileStat = await stat(path);
  if (!fileStat.isFile()) {
    throw new Error(`Arquivo de entrada inválido: ${relPath}`);
  }
  if (fileStat.size > MAX_RAW_FILE_BYTES) {
    throw new Error(
      `Arquivo de entrada excede o teto de leitura (${MAX_RAW_FILE_BYTES} bytes): ${relPath}`,
    );
  }
  return { path, bytes: fileStat.size };
}

/**
 * Plano dry: lê só prep.json + metadados dos arquivos locais. Não converte,
 * não baixa e não escreve nada. Idioma divergente e arquivos ausentes viram
 * recusas explícitas no plano.
 */
export async function planPreparedCatalog(
  entry: AllowlistEntry,
  inputDir: string,
  prepared?: PreparedWorkFile,
): Promise<DryPlan> {
  const work = prepared ?? (await loadPreparedWork(inputDir));
  const inputRoot = await realpath(inputDir);
  const refusals: string[] = [];
  const chapters: DryChapterPlan[] = [];
  for (const chapter of work.chapters) {
    if (chapter.language !== undefined && chapter.language !== entry.language) {
      refusals.push(
        `Capítulo ${chapter.number} com idioma ${chapter.language} != allowlist ${entry.language}`,
      );
    }
    let rawBytes = 0;
    for (const pageFile of chapter.pages) {
      try {
        rawBytes += (await statInputFile(inputRoot, pageFile)).bytes;
      } catch (error) {
        refusals.push(
          `Capítulo ${chapter.number}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    chapters.push({
      number: chapter.number,
      title: chapter.title,
      language: entry.language,
      pageFiles: chapter.pages.length,
      rawBytes,
    });
  }
  return {
    slug: catalogSlug(entry),
    adapter: entry.adapter,
    chapters,
    refusals,
  };
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

/**
 * Constrói o catálogo em staging (assets primeiro, manifest.json por último
 * via rename atômico no mesmo filesystem), valida o staging inteiro com o
 * mesmo validador da CLI e só então publica movendo staging -> destino.
 * Recusa destino existente e qualquer estouro de limite; em falha, staging é
 * removido e o destino não é criado.
 */
export async function buildCatalog(options: {
  entry: AllowlistEntry;
  inputDir: string;
  outDir: string;
}): Promise<BuildCatalogResult> {
  const { entry } = options;
  const inputRoot = await realpath(options.inputDir);
  const outAbs = resolve(options.outDir);
  if (await pathExists(outAbs)) {
    throw new Error(
      `Diretório de saída já existe (recusa sobrescrever): ${outAbs}`,
    );
  }
  const prepared = await loadPreparedWork(inputRoot);
  const mangaMetadata = buildMangaMetadata(entry, prepared.work);
  await validateMangaMetadata(mangaMetadata, catalogSlug(entry));
  for (const chapter of prepared.chapters) {
    if (chapter.language !== undefined && chapter.language !== entry.language) {
      throw new Error(
        `Capítulo ${chapter.number} com idioma ${chapter.language} != allowlist ${entry.language}`,
      );
    }
    await validateChapterMetadata(
      buildChapterMetadata(entry, chapter),
      chapter.number,
      entry.language,
    );
  }

  const staging = `${outAbs}.staging-${process.pid}`;
  await rm(staging, { recursive: true, force: true });
  try {
    await mkdir(staging, { recursive: true });
    const builtChapters: BuiltChapter[] = [];
    for (const chapter of prepared.chapters) {
      const converted: Buffer[] = [];
      for (const pageFile of chapter.pages) {
        const { path } = await statInputFile(inputRoot, pageFile);
        const raw = await readFile(path);
        if (raw.length > MAX_RAW_FILE_BYTES) {
          throw new Error(
            `Arquivo de entrada excede o teto de leitura (${MAX_RAW_FILE_BYTES} bytes): ${pageFile}`,
          );
        }
        converted.push(...(await convertPageImage(raw)));
      }
      if (converted.length === 0 || converted.length > MAX_PAGES) {
        throw new Error(
          `Capítulo ${chapter.number} com ${converted.length} páginas após conversão (limite ${MAX_PAGES})`,
        );
      }
      const totalBytes = converted.reduce((sum, page) => sum + page.length, 0);
      if (totalBytes > MAX_CHAPTER_BYTES) {
        throw new Error('Capítulo excede o limite de tamanho');
      }
      builtChapters.push({
        slug: catalogSlug(entry),
        chapterLabel: chapterLabel(chapter),
        chapterNumber: chapter.number,
        title: chapter.title,
        language: entry.language,
        mangaMetadata,
        chapterMetadata: buildChapterMetadata(entry, chapter),
        pages: converted,
      });
    }

    const entries = await buildManifestEntries(builtChapters);
    const flatPages = builtChapters.flatMap((built) => built.pages);
    for (const [index, entryRecord] of entries.entries()) {
      const page = flatPages[index]!;
      const target = join(staging, entryRecord.file);
      await mkdir(join(target, '..'), { recursive: true });
      await writeFile(target, page);
    }

    const manifest: Manifest = { version: 1, entries };
    const tmpManifest = join(staging, 'manifest.json.tmp');
    await writeFile(
      tmpManifest,
      `${JSON.stringify(manifest, null, 2)}\n`,
      'utf8',
    );
    await rename(tmpManifest, join(staging, 'manifest.json'));

    const validation = await validateCatalogDir(staging);
    if (!validation.valid) {
      throw new Error(
        `Catálogo montado falhou na validação: ${validation.errors[0] ?? 'erro desconhecido'}`,
      );
    }
    await rename(staging, outAbs);
    return {
      outDir: outAbs,
      entries: entries.length,
      groups: validation.groups,
    };
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

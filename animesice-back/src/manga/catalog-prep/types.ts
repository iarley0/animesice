// Contratos do prep offline de catálogo (Cycle 2).
//
// Este módulo é apenas tipos/limites: nenhuma rede, nenhum Nest, nenhum
// acesso ao runtime. O adaptador de fonte (Cycle 3) recebe fetcher injetado;
// o fetch real, quando existir, DEVE passar por um wrapper com teto de bytes
// (conceito: `FetchBytesCapped` abaixo, no espírito de `fetchSafeRaw` do
// scrape — teto por asset e por documento HTML, erro em vez de truncar).
// Neste ciclo o único caminho de build é entrada local preparada (`local-dir`).

export const MAX_PAGES = 100;
export const MAX_PAGE_BYTES = 4 * 1024 * 1024;
export const MAX_CHAPTER_BYTES = 40 * 1024 * 1024;
export const MAX_MANIFEST_BYTES = 10 * 1024 * 1024;
export const MAX_DIMENSION = 6000;
export const MAX_PIXELS = 24_000_000;

export type AccessClassification = 'FREE' | 'BLOCKED' | 'UNKNOWN';

export interface PageImageRef {
  url: string;
  alt?: string;
}

export interface DiscoveredWork {
  sourceWorkUrl: string;
  title: string;
}

export interface ChapterRef {
  number: number;
  title: string;
  language: string;
  url: string;
  access: AccessClassification;
}

export interface ChapterPages {
  chapter: ChapterRef;
  access: AccessClassification;
  pages: PageImageRef[];
}

export interface ClassifyAccessInput {
  /** Fragmento HTML do item do capítulo na listagem (escopo do marcador). */
  listingItemHtml?: string;
  /** Documento HTML da página do capítulo (ausente = capítulo não aberto). */
  chapterHtml?: string;
  pageImageCount: number;
}

export interface SourceAdapter {
  readonly id: string;
  discoverWork(sourceWorkUrl: string): Promise<DiscoveredWork>;
  listChapters(work: DiscoveredWork): Promise<ChapterRef[]>;
  getChapterPages(chapter: ChapterRef): Promise<ChapterPages>;
  classifyAccess(input: ClassifyAccessInput): AccessClassification;
}

/** Fetcher de HTML injetado no adaptador (testes usam fixtures, sem rede). */
export type FetchText = (url: string) => Promise<string>;

/**
 * Conceito do fetch de imagens do Cycle 3: toda leitura de bytes (remota ou
 * local) respeita `maxBytes` ANTES de materializar o Buffer — excesso é erro,
 * nunca truncamento silencioso. O prep local aplica o mesmo teto a arquivos.
 */
export type FetchBytesCapped = (
  url: string,
  maxBytes: number,
) => Promise<Buffer>;

import type {
  AccessClassification,
  ChapterPages,
  ChapterRef,
  ClassifyAccessInput,
  DiscoveredWork,
  FetchText,
  PageImageRef,
  SourceAdapter,
} from './types';

// Adaptador Fliptru contra os seletores MEDIDOS no probe do Cycle 1
// (relatorio.md em /tmp/opencode/fliptru-probe):
// - capítulo = página HTML única; imagens em ordem de documento via <img src>
//   (tags multi-linha, aspas duplas observadas — simples aceitas por defesa);
// - ordem NUNCA por nome de arquivo (anomalia pag7.webp; cap.018 usa
//   slug+timestamp): posição no documento + alt="Página N" são o contrato;
// - listagem paginada de 10 em 10 (.chapter-list-item, href dupla observada);
// - pixel de tracking (facebook.com/tr, display:none) não é página;
// - classificação escopada ao capítulo: marcador de cadeado em
//   .chapter-list-item ou página do capítulo sem imagens = BLOCKED; chrome
//   global ("Adquirir moedas", "Entrar", caixa de doação) é ignorado.
//
// Cycle 2 entrega parser + interface com fetcher injetado (testes usam
// fixtures HTML, zero rede). O fetch real entra no Cycle 3 via wrapper com
// teto de bytes (ver FetchBytesCapped em types.ts); este adaptador nunca
// monta Buffer de imagem — só enumera referências.

const BLOCKED_MARKERS = ['fa-lock', 'bi-lock', 'bloquead', 'desbloquear'];
const MEDIA_HOST_MARKER = 'media.fliptru';
const MAX_LISTING_PAGES = 50;

function hasBlockedMarker(fragment: string): boolean {
  const low = fragment.toLowerCase();
  return BLOCKED_MARKERS.some((marker) => low.includes(marker));
}

export function classifyFliptruAccess(
  input: ClassifyAccessInput,
): AccessClassification {
  if (
    input.listingItemHtml !== undefined &&
    hasBlockedMarker(input.listingItemHtml)
  ) {
    return 'BLOCKED';
  }
  if (input.chapterHtml !== undefined) {
    if (input.pageImageCount > 0) {
      return hasBlockedMarker(input.chapterHtml) ? 'BLOCKED' : 'FREE';
    }
    // Documento de capítulo aberto sem nenhuma imagem de página: o site
    // substitui as páginas pelo cadeado/paywall (Cycle 1, H4).
    return 'BLOCKED';
  }
  if (input.listingItemHtml !== undefined) {
    // Item de listagem sem cadeado, mas capítulo ainda não aberto: acesso
    // só é confirmado em getChapterPages.
    return 'UNKNOWN';
  }
  return 'UNKNOWN';
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function stripTags(html: string): string {
  return decodeBasicEntities(html.replace(/<[^>]*>/g, ' ')).replace(
    /\s+/g,
    ' ',
  );
}

function attrValue(tag: string, name: string): string | null {
  const match = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
  return match?.[1] ?? null;
}

/**
 * Parser da listagem de capítulos. Cada `.chapter-list-item` é um segmento;
 * a âncora traz href (ambas as aspas) e texto "NNN - Título". Itens sem esse
 * formato são ignorados (nunca adivinhados). `access` sai UNKNOWN salvo
 * cadeado explícito no item — FREE só após abrir o capítulo.
 */
export function parseChapterListHtml(
  html: string,
  baseUrl: string,
  language = 'pt-BR',
): ChapterRef[] {
  const segments = html.split('chapter-list-item').slice(1);
  const refs: ChapterRef[] = [];
  const seenUrls = new Set<string>();
  for (const segment of segments) {
    const anchor =
      /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(
        segment,
      );
    if (!anchor) continue;
    const text = stripTags(anchor[2] ?? '').trim();
    const heading = /^(\d+)\s*-\s*(.+)$/.exec(text);
    if (!heading) continue;
    let url: string;
    try {
      url = new URL(anchor[1] ?? '', baseUrl).href;
    } catch {
      continue;
    }
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    refs.push({
      number: Number.parseInt(heading[1] ?? '0', 10),
      title: (heading[2] ?? '').trim(),
      language,
      url,
      access: classifyFliptruAccess({
        listingItemHtml: segment.slice(0, 2500),
        pageImageCount: 0,
      }),
    });
  }
  return refs;
}

/** Próxima página da listagem (`chapters?order=asc&page=N`), se houver. */
export function parseNextChapterListPage(
  html: string,
  baseUrl: string,
): string | null {
  const hrefs = [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(
    (match) => match[1] ?? '',
  );
  let best: { page: number; url: string } | null = null;
  for (const href of hrefs) {
    const pageMatch = /[?&]page=(\d+)/.exec(href);
    if (!pageMatch || !href.includes('chapters')) continue;
    const page = Number.parseInt(pageMatch[1] ?? '0', 10);
    if (!best || page > best.page) {
      let url: string;
      try {
        url = new URL(href, baseUrl).href;
      } catch {
        continue;
      }
      best = { page, url };
    }
  }
  return best?.url ?? null;
}

/**
 * Imagens de página do capítulo em ordem de documento (ordem de leitura).
 * Tags multi-linha são suportadas; pixel de tracking e imagens com
 * display:none são descartados; só entram srcs do host de mídia medido.
 */
export function parseChapterPagesHtml(
  html: string,
  mediaHostMarker: string = MEDIA_HOST_MARKER,
): PageImageRef[] {
  const tags = html.match(/<img\b[\s\S]*?>/gi) ?? [];
  const pages: PageImageRef[] = [];
  for (const tag of tags) {
    const src = attrValue(tag, 'src');
    if (!src || src.startsWith('data:')) continue;
    if (/display\s*:\s*none/i.test(tag)) continue;
    if (src.includes('facebook.com/tr')) continue;
    if (!src.includes(mediaHostMarker)) continue;
    const alt = attrValue(tag, 'alt');
    pages.push(alt ? { url: src, alt } : { url: src });
  }
  return pages;
}

export interface FliptruAdapterDeps {
  fetchText: FetchText;
  language?: string;
}

export class FliptruAdapter implements SourceAdapter {
  readonly id = 'fliptru';

  constructor(private readonly deps: FliptruAdapterDeps) {}

  async discoverWork(sourceWorkUrl: string): Promise<DiscoveredWork> {
    const html = await this.deps.fetchText(sourceWorkUrl);
    const heading =
      /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html) ??
      /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title = heading ? stripTags(heading[1] ?? '').trim() : '';
    if (!title) {
      throw new Error('Fliptru: título da obra não encontrado');
    }
    return { sourceWorkUrl, title };
  }

  async listChapters(work: DiscoveredWork): Promise<ChapterRef[]> {
    const language = this.deps.language ?? 'pt-BR';
    const all: ChapterRef[] = [];
    const seenByNumber = new Set<number>();
    const visited = new Set<string>();
    let url: string | null = work.sourceWorkUrl;
    for (let page = 0; page < MAX_LISTING_PAGES && url; page += 1) {
      if (visited.has(url)) break;
      visited.add(url);
      const html = await this.deps.fetchText(url);
      for (const ref of parseChapterListHtml(html, url, language)) {
        if (seenByNumber.has(ref.number)) continue;
        seenByNumber.add(ref.number);
        all.push(ref);
      }
      url = parseNextChapterListPage(html, url);
    }
    return all.sort((a, b) => a.number - b.number);
  }

  async getChapterPages(chapter: ChapterRef): Promise<ChapterPages> {
    const html = await this.deps.fetchText(chapter.url);
    const pages = parseChapterPagesHtml(html);
    const access = classifyFliptruAccess({
      chapterHtml: html,
      pageImageCount: pages.length,
    });
    return { chapter: { ...chapter, access }, access, pages };
  }

  classifyAccess(input: ClassifyAccessInput): AccessClassification {
    return classifyFliptruAccess(input);
  }
}

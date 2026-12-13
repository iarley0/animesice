/**
 * Fonte MangaLivre — parsing puro do site mangalivre.to para o auto-ingestão.
 * Nenhum fetch aqui: o serviço consome estas funções com HTML já baixado.
 * URLs são apenas operacionais (fetch) e nunca persistidas.
 */
import type { MangaMetadata } from '../manga.service';
import { decodeHtmlEntities } from './pepper-source';

export interface MangalivreSourceDef {
  slug: string;
  workUrl: string;
  language: string;
}

export const MANGALIVRE_SITEMAP_URL =
  'https://mangalivre.to/wp-manga-sitemap.xml';

export function parseMangalivreWorkSitemap(xml: string): string[] {
  const seen = new Set<string>();
  const workUrls: string[] = [];
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/gi)) {
    const loc = match[1]!.trim();
    const workMatch = /^https:\/\/mangalivre\.to\/manga\/([a-z0-9-]+)\/$/.exec(
      loc,
    );
    if (!workMatch) continue;
    const workUrl = `https://mangalivre.to/manga/${workMatch[1]!}/`;
    if (seen.has(workUrl)) continue;
    seen.add(workUrl);
    workUrls.push(workUrl);
  }
  return workUrls;
}

export function mangalivreCatalogSlug(sourceSlug: string): string {
  return sourceSlug.replace(/-(?:ptbr|pt-br)$/, '');
}

export const MANGALIVRE_SOURCES: readonly MangalivreSourceDef[] = [
  {
    slug: 'one-piece',
    workUrl: 'https://mangalivre.to/manga/one-piece-ptbr/',
    language: 'pt-BR',
  },
];

export interface MangalivreChapterRef {
  number: number;
  title: string;
  url: string;
  language: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanText(fragment: string): string {
  return decodeHtmlEntities(fragment.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tag: string, name: string): string | undefined {
  const quoted = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(["'])(.*?)\\1`,
    'i',
  ).exec(tag);
  if (quoted) return quoted[2];
  const unquoted = new RegExp(`(?:^|\\s)${name}\\s*=\\s*([^\\s>]+)`, 'i').exec(
    tag,
  );
  return unquoted?.[1];
}

function classTokens(tag: string): string[] {
  const classAttr = extractAttr(tag, 'class');
  return classAttr ? classAttr.split(/\s+/).filter(Boolean) : [];
}

function divContentFromOpenTagEnd(
  html: string,
  contentStart: number,
): { content: string; end: number; closed: boolean } {
  let depth = 1;
  const divRe = /<\/?div\b[^>]*>/gi;
  divRe.lastIndex = contentStart;
  let match: RegExpExecArray | null;
  while ((match = divRe.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        return {
          content: html.slice(contentStart, match.index),
          end: divRe.lastIndex,
          closed: true,
        };
      }
    } else if (!match[0].endsWith('/>')) {
      depth += 1;
    }
  }
  return { content: html.slice(contentStart), end: html.length, closed: false };
}

function boundedDivContent(html: string, tokenIdx: number): string | undefined {
  const openEnd = html.indexOf('>', tokenIdx);
  if (openEnd < 0) return undefined;
  const block = divContentFromOpenTagEnd(html, openEnd + 1);
  return block.closed ? block.content : undefined;
}

function chapterBoxSegments(html: string): string[] {
  const segments: string[] = [];
  const divRe = /<div\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = divRe.exec(html)) !== null) {
    const tag = match[0];
    if (tag.endsWith('/>')) continue;
    if (!classTokens(tag).includes('chapter-box')) continue;
    const block = divContentFromOpenTagEnd(html, divRe.lastIndex);
    segments.push(block.content);
    divRe.lastIndex = block.end;
  }
  return segments;
}

export function parseMangalivreChapterList(
  html: string,
  baseUrl: string,
  language = 'pt-BR',
): MangalivreChapterRef[] {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return [];
  }
  const slugMatch = /\/manga\/([^/]+)/.exec(base.pathname);
  if (!slugMatch) return [];

  const slug = slugMatch[1]!;
  const chapterPathRe = new RegExp(
    `^/manga/${escapeRegExp(slug)}/capitulo-(\\d+)(?:[-_](\\d+))?/?$`,
  );
  const anchorRe = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/i;

  const byNumber = new Map<number, MangalivreChapterRef>();
  for (const segment of chapterBoxSegments(html)) {
    const match = anchorRe.exec(segment);
    if (!match) continue;
    const href = match[2]!.trim();
    let resolved: URL | undefined;
    if (/^https?:\/\//i.test(href)) {
      try {
        const url = new URL(href);
        if (url.origin === base.origin) resolved = url;
      } catch {
        resolved = undefined;
      }
    } else if (href.startsWith('/') && !href.startsWith('//')) {
      try {
        resolved = new URL(href, base);
      } catch {
        resolved = undefined;
      }
    }
    if (!resolved) continue;

    const pathMatch = chapterPathRe.exec(resolved.pathname);
    if (!pathMatch) continue;
    const number = pathMatch[2]
      ? Number(`${pathMatch[1]}.${pathMatch[2]}`)
      : Number(pathMatch[1]);
    if (!Number.isFinite(number)) continue;
    if (byNumber.has(number)) continue;

    let title = cleanText(match[3]!);
    title = title.replace(/(\d)\.$/, '$1');
    if (!title) title = `Capítulo ${number}`;

    const pathname = resolved.pathname.endsWith('/')
      ? resolved.pathname
      : `${resolved.pathname}/`;
    byNumber.set(number, {
      number,
      title,
      url: `${resolved.origin}${pathname}`,
      language,
    });
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

const PAGE_PATH_RE =
  /^\/wp-content\/uploads\/WP-manga\/data\/manga_[^/]+\/[^/]+\/[^/]+\.(webp|jpg|jpeg|png)$/;

export function parseMangalivreChapterPages(
  html: string,
  chapterRef: MangalivreChapterRef,
): string[] {
  let chapterUrl: URL;
  try {
    chapterUrl = new URL(chapterRef.url);
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const pages: string[] = [];
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    if (!classTokens(tag).includes('wp-manga-chapter-img')) continue;
    const srcRaw = extractAttr(tag, 'src');
    if (!srcRaw) continue;
    const src = srcRaw.trim();
    if (!src) continue;
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    if (url.host !== chapterUrl.host) continue;
    if (!PAGE_PATH_RE.test(url.pathname)) continue;
    const normalized = url.href;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    pages.push(normalized);
  }
  return pages;
}

export function parseMangalivreWorkMetadata(
  html: string,
  slug: string,
  language: string,
): MangaMetadata {
  const titleMatch = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const title = (titleMatch ? cleanText(titleMatch[1]!) : '') || slug;

  let synopsis = '';
  const descriptionIdx = html.indexOf('description-summary');
  if (descriptionIdx >= 0) {
    const bounded = boundedDivContent(html, descriptionIdx);
    if (bounded !== undefined) {
      const headingMatch = /<div[^>]*c-blog__heading/i.exec(bounded);
      const fragment = headingMatch
        ? bounded.slice(0, headingMatch.index)
        : bounded;
      synopsis = cleanText(fragment);
    }
  }
  if (!synopsis) synopsis = title;

  let author: string | undefined;
  const authorHeadingIdx = html.search(/Autor\s*\(es\)/i);
  if (authorHeadingIdx >= 0) {
    const after = html.slice(authorHeadingIdx);
    const authorMatch =
      /<div[^>]*class\s*=\s*(["'])[^"']*author-content[^"']*\1[^>]*>([\s\S]*?)<\/div>/i.exec(
        after,
      );
    if (authorMatch) {
      const cleaned = cleanText(authorMatch[2]!).replace(/\s+,/g, ',').trim();
      if (cleaned) author = cleaned;
    }
  }

  const genres: string[] = [];
  const genresIdx = html.indexOf('genres-content');
  if (genresIdx >= 0) {
    // Recorta até o </div> que fecha genres-content, contando divs aninhadas;
    // se nunca fechar, omite os gêneros em vez de colher âncoras posteriores.
    const bounded = boundedDivContent(html, genresIdx);
    if (bounded !== undefined) {
      for (const match of bounded.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
        const text = cleanText(match[1]!);
        if (text) genres.push(text);
      }
    }
  }

  let statusText = '';
  const statusIdx = html.search(/\bStatus\b/);
  if (statusIdx >= 0) {
    const after = html.slice(statusIdx);
    const statusMatch =
      /<div[^>]*class\s*=\s*(["'])[^"']*summary-content[^"']*\1[^>]*>([\s\S]*?)<\/div>/i.exec(
        after,
      );
    if (statusMatch) statusText = cleanText(statusMatch[2]!);
  }
  let status: MangaMetadata['status'] = 'ONGOING';
  if (/em andamento/i.test(statusText)) {
    status = 'ONGOING';
  } else if (/(completo|concluído|concluido)/i.test(statusText)) {
    status = 'COMPLETED';
  } else if (/(hiato|pausado)/i.test(statusText)) {
    status = 'HIATUS';
  } else if (/cancelado/i.test(statusText)) {
    status = 'CANCELLED';
  }

  const metadata: MangaMetadata = {
    slug,
    title,
    synopsis,
    status,
    languages: [language],
  };
  if (author) metadata.author = author;
  if (genres.length > 0) metadata.genres = genres;
  return metadata;
}

/**
 * Fonte oficial Pepper&Carrot (CC BY 4.0) — parsing puro e testável do site
 * peppercarrot.com para o auto-ingestão (Cycle 3). Nenhum fetch aqui: o
 * serviço consome estas funções com HTML já baixado via fetchSafeRaw.
 *
 * Estrutura conhecida do site:
 * - listagem: /{pt|en}/webcomics/peppercarrot.html com links
 *   /{lang}/webcomic/epNN_Slug.html
 * - episódio: <title>Episódio N: Título - Pepper&Carrot</title> e imagens
 *   /0_sources/epNN_Slug/{hi-res|low-res}/{lang}_..._ENNPpp.jpg
 */
import type { MangaMetadata } from '../manga.service';

export const PEPPER_BASE_URL = 'https://www.peppercarrot.com';
export const PEPPER_SLUG = 'pepper-and-carrot';
export const PEPPER_LICENSE =
  'CC BY 4.0 (commercial use permitted with attribution): https://creativecommons.org/licenses/by/4.0/';

export interface PepperLanguageSource {
  /** Segmento de idioma no site ("pt" | "en"). */
  siteLang: string;
  /** Código de idioma do catálogo ("pt-BR" | "en"). */
  language: string;
  credits: string;
  listUrl: string;
}

const PT_CREDITS =
  'Arte e roteiro: David Revoy. Português (Brasil): tradução Frederico Batista, correção Alexandre E. Almeida. Inglês original: proofreading Amireeti e Alex Gryson.';
const EN_CREDITS =
  'Arte e roteiro: David Revoy. English original. Proofreading: Amireeti and Alex Gryson.';

export const PEPPER_SOURCES: readonly PepperLanguageSource[] = [
  {
    siteLang: 'pt',
    language: 'pt-BR',
    credits:
      'Arte e roteiro: David Revoy. Tradução: Frederico Batista. Correção: Alexandre E. Almeida.',
    listUrl: `${PEPPER_BASE_URL}/pt/webcomics/peppercarrot.html`,
  },
  {
    siteLang: 'en',
    language: 'en',
    credits: EN_CREDITS,
    listUrl: `${PEPPER_BASE_URL}/en/webcomics/peppercarrot.html`,
  },
];

export const PEPPER_MANGA_METADATA: MangaMetadata = {
  slug: PEPPER_SLUG,
  title: 'Pepper&Carrot',
  synopsis:
    'Webcomic de fantasia de David Revoy. Reprodução WebP; licença CC BY 4.0: https://creativecommons.org/licenses/by/4.0/',
  author: 'David Revoy',
  artist: 'David Revoy',
  genres: ['fantasy', 'webcomic'],
  languages: ['pt-BR', 'en'],
  status: 'ONGOING',
  credits: PT_CREDITS,
  sourceUrl:
    'https://www.peppercarrot.com/pt/webcomic-sources/ep01_Potion-of-Flight.html',
  license: PEPPER_LICENSE,
};

export interface PepperEpisodeRef {
  number: number;
  /** Arquivo "ep05_Special-holiday-episode.html". */
  file: string;
  /** Diretório "ep05_Special-holiday-episode" (sem .html). */
  dir: string;
  url: string;
}

export function parsePepperEpisodeList(
  html: string,
  siteLang: string,
): PepperEpisodeRef[] {
  const pattern = new RegExp(
    `(?:${PEPPER_BASE_URL})?/${siteLang}/webcomic/(ep(\\d+)_[A-Za-z0-9_-]+\\.html)`,
    'g',
  );
  const byNumber = new Map<number, PepperEpisodeRef>();
  for (const match of html.matchAll(pattern)) {
    const file = match[1]!;
    const number = Number(match[2]);
    if (!Number.isSafeInteger(number) || number < 1) continue;
    if (byNumber.has(number)) continue;
    byNumber.set(number, {
      number,
      file,
      dir: file.replace(/\.html$/, ''),
      url: `${PEPPER_BASE_URL}/${siteLang}/webcomic/${file}`,
    });
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, code: string) =>
      String.fromCodePoint(parseInt(code, 16)),
    )
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&apos;|&#39;/g, "'");
}

export interface PepperEpisodePage {
  title: string;
  /** URLs das páginas em ordem de leitura (hi-res quando existe). */
  images: string[];
}

const IMAGE_URL_RE =
  /https:\/\/www\.peppercarrot\.com\/0_sources\/(ep\d+_[^"/]+)\/(hi-res|low-res)\/([^"/]+\.(?:jpe?g|png|gif|webp))/gi;

export function parsePepperEpisodePage(
  html: string,
  episode: PepperEpisodeRef,
): PepperEpisodePage {
  const titleMatch = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  const rawTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1]!)
        .replace(/\s*-\s*Pepper&Carrot\s*$/i, '')
        .trim()
    : '';
  const title = rawTitle || `Episódio ${episode.number}`;

  const pad = String(episode.number).padStart(2, '0');
  const pageFileRe = new RegExp(`_E${pad}P(\\d+)\\.`, 'i');
  const byFile = new Map<
    string,
    { url: string; hiRes: boolean; order: number }
  >();
  for (const match of html.matchAll(IMAGE_URL_RE)) {
    const [, dir, variant, file] = match as unknown as [
      string,
      string,
      string,
      string,
    ];
    if (dir.toLowerCase() !== episode.dir.toLowerCase()) continue;
    const pageMatch = pageFileRe.exec(file);
    if (!pageMatch) continue;
    const order = Number(pageMatch[1]);
    const url = `https://www.peppercarrot.com/0_sources/${dir}/${variant}/${file}`;
    const hiRes = variant.toLowerCase() === 'hi-res';
    const existing = byFile.get(file.toLowerCase());
    if (!existing || (hiRes && !existing.hiRes)) {
      byFile.set(file.toLowerCase(), { url, hiRes, order });
    }
  }
  const images = [...byFile.values()]
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.url);
  return { title, images };
}

/** URL low-res correspondente (fallback quando a hi-res não existe). */
export function lowResVariantUrl(url: string): string {
  return url.replace('/hi-res/', '/low-res/');
}

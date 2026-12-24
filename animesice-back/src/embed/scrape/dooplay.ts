import { fetchSafeRaw } from '@/common/ssrf';

export interface DooplayOption {
  post: string;
  nume: string;
  type: string;
}

export interface DooplayResolveResult {
  videos: string[];
  playerTokens: string[];
  embedUrls: string[];
}

const DEFAULT_TIMEOUT_MS = 25_000;
const MAX_DOOPLAY_OPTIONS = 6;
const SAFE_PARAM_RE = /^[a-z0-9_-]+$/i;

const DIRECT_MEDIA_RE = /\.(?:mp4|m3u8)(?:$|[?#])/i;
const PLAYER_TOKEN_RE =
  /^https?:\/\/(?:www\.)?(?:blogger\.com\/video\.g\?token=|youtube(?:-nocookie)?\.com\/embed\/|(?:filemoon\.sx|mixdrop\.ag|mxdrop\.click|embedwish\.com)\/e\/)/i;
const IFRAME_SRC_RE = /<iframe[^>]+src=["']([^"']+)["']/i;
const TAG_RE =
  /<[a-z][^>]*\bclass=["'][^"']*\bdooplay_player_option\b[^"']*["'][^>]*>/gi;

function decodeHtml(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/\\\//g, '/').trim();
}

function readAttr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\b${name}=["']([^"']+)["']`, 'i'));
  return match?.[1]?.trim() ?? null;
}

/**
 * Extrai opções do player AJAX do tema WordPress Dooplay (`data-post`,
 * `data-nume`, `data-type` em elementos com classe `dooplay_player_option`).
 */
export function parseDooplayOptions(html: string): DooplayOption[] {
  const out: DooplayOption[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(TAG_RE)) {
    const tag = match[0];
    const post = readAttr(tag, 'data-post');
    const nume = readAttr(tag, 'data-nume');
    const type = readAttr(tag, 'data-type');
    if (
      !post ||
      !nume ||
      !type ||
      !SAFE_PARAM_RE.test(post) ||
      !SAFE_PARAM_RE.test(nume) ||
      !SAFE_PARAM_RE.test(type)
    ) {
      continue;
    }
    const key = `${post}:${type}:${nume}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ post, nume, type });
    if (out.length >= MAX_DOOPLAY_OPTIONS) break;
  }
  return out;
}

function normalizeEmbedUrl(raw: string, origin: string): string | null {
  const cleaned = decodeHtml(raw);
  if (!cleaned) return null;
  const iframeMatch = cleaned.match(IFRAME_SRC_RE);
  const candidate = iframeMatch?.[1] ? decodeHtml(iframeMatch[1]) : cleaned;
  try {
    const url = new URL(candidate, `${origin}/`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Consulta `GET https://<host>/wp-json/dooplayer/v2/<post>/<type>/<nume>` para
 * cada opção encontrada no HTML inicial e separa mídias diretas, playerTokens
 * (Blogger/YouTube/espelhos headful) e URLs de embed genéricas.
 */
export async function resolveDooplayPlayers(
  episodeUrl: string,
  html: string,
  ua: string,
  config?: { timeoutMs?: number; maxOptions?: number },
): Promise<DooplayResolveResult> {
  const options = parseDooplayOptions(html).slice(
    0,
    config?.maxOptions ?? MAX_DOOPLAY_OPTIONS,
  );
  if (options.length === 0) {
    return { videos: [], playerTokens: [], embedUrls: [] };
  }

  const origin = new URL(episodeUrl).origin;
  const timeoutMs = config?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const videos = new Set<string>();
  const playerTokens = new Set<string>();
  const embedUrls = new Set<string>();

  for (const opt of options) {
    const apiUrl = `${origin}/wp-json/dooplayer/v2/${encodeURIComponent(opt.post)}/${encodeURIComponent(opt.type)}/${encodeURIComponent(opt.nume)}`;
    try {
      const { response, dispatcher } = await fetchSafeRaw(
        apiUrl,
        {
          headers: {
            'user-agent': ua,
            'accept-language': 'pt-BR,pt;q=0.9',
            accept: 'application/json, text/plain, */*',
            referer: episodeUrl,
          },
        },
        timeoutMs,
      );
      let raw: string;
      try {
        if (!response.ok) continue;
        raw = await response.text();
      } finally {
        await dispatcher.close();
      }

      const parsed = JSON.parse(raw) as {
        embed_url?: string;
        embedUrl?: string;
      };
      const rawEmbed = parsed.embed_url ?? parsed.embedUrl;
      if (typeof rawEmbed !== 'string') continue;
      const embedUrl = normalizeEmbedUrl(rawEmbed, origin);
      if (!embedUrl) continue;

      embedUrls.add(embedUrl);
      if (DIRECT_MEDIA_RE.test(embedUrl)) {
        videos.add(embedUrl);
      } else if (PLAYER_TOKEN_RE.test(embedUrl)) {
        playerTokens.add(embedUrl);
      }
    } catch {
      // Uma opção quebrada não deve abortar as demais opções do episódio.
      continue;
    }
  }

  return {
    videos: [...videos],
    playerTokens: [...playerTokens],
    embedUrls: [...embedUrls],
  };
}

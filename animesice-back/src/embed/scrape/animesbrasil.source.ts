import { Injectable } from '@nestjs/common';
import type { Page } from 'playwright';
import { fetchSafeRaw } from '@/common/ssrf';
import type {
  EpisodeUrlQuery,
  HttpExtractContext,
  ScrapeEpisodeResult,
  ScrapeSource,
} from './scrape-source.interface';
import {
  extractAllIframes,
  extractVideoElements,
  keepVideoUrls,
} from './extract';

const ANIMESBRASIL_HOST = 'https://animesbrasil.me';
export const ANIMESBRASIL_HOST_RE =
  /^https?:\/\/(?:[^/?#]+\.)?animesbrasil\.me(?:[/?#]|$)/i;
const BLOGGER_TOKEN_RE =
  /https?:\/\/(?:www\.)?blogger\.com\/video\.g\?token=[a-zA-Z0-9_-]+/gi;

const DEFAULT_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/**
 * Adapter animesbrasil.me — extração HTTP de tokens Blogger (video.g?token=...).
 *
 * Domínio próprio de catálogo (distinto de animesbrasilonline). Reusa o fluxo
 * existente de `playerTokens` do ScrapeService para resolver o token Blogger em
 * `.mp4` googlevideo via Playwright.
 */
@Injectable()
export class AnimesbrasilScrapeSource implements ScrapeSource {
  readonly id = 'animesbrasil';

  supports(url: string): boolean {
    return ANIMESBRASIL_HOST_RE.test(url);
  }

  slugVariants(animeSlug: string): string[] {
    const stripped = animeSlug.replace(/-(?:dublado|legendado)(?:-\d+)?$/i, '');
    return [animeSlug, stripped].filter(
      (slug, i, all) => !!slug && all.indexOf(slug) === i,
    );
  }

  episodeUrl(animeSlug: string, episodeNumber: number): string {
    return `${ANIMESBRASIL_HOST}/episodio/${animeSlug}-episodio-${episodeNumber}`;
  }

  templateUrls(query: EpisodeUrlQuery): string[] {
    if ((query.season ?? 1) > 1) return [];
    return this.slugVariants(query.animeSlug).map((slug) =>
      this.episodeUrl(slug, query.episodeNumber),
    );
  }

  async resolveEpisodeUrls(query: EpisodeUrlQuery): Promise<string[]> {
    if ((query.season ?? 1) > 1) return [];
    for (const slug of this.slugVariants(query.animeSlug)) {
      const candidate = this.episodeUrl(slug, query.episodeNumber);
      if (await this.exists(candidate, slug, query.episodeNumber)) {
        return [candidate];
      }
    }
    return [];
  }

  async extractHttp(ctx: HttpExtractContext): Promise<ScrapeEpisodeResult> {
    if (!ANIMESBRASIL_HOST_RE.test(ctx.episodeUrl)) {
      throw new Error(`animesbrasil: host não permitido (${ctx.episodeUrl})`);
    }
    let html: string;
    let finalUrl: string;
    try {
      ({ html, finalUrl } = await this.get(
        ctx.episodeUrl,
        ctx.ua || DEFAULT_UA,
      ));
    } catch (err) {
      throw new Error(
        `animesbrasil: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }

    if (
      !ANIMESBRASIL_HOST_RE.test(finalUrl) ||
      !/\/episodio\/[^/?#]+-episodio-\d+(?:\/|$|\?|#)/i.test(finalUrl)
    ) {
      throw new Error(
        `animesbrasil: ${ctx.episodeUrl} redirecionou para destino inválido`,
      );
    }

    const playerTokens = this.parseBloggerTokens(html);
    if (playerTokens.length === 0) {
      throw new Error(
        `animesbrasil: ${ctx.episodeUrl} sem token Blogger válido`,
      );
    }

    if (ctx.audio) {
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const hint = `${finalUrl} ${titleMatch?.[1] ?? ''}`
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const isDub = /\b(dublado|dub|pt[-_ ]?br|portugues)\b/.test(hint);
      const isSub = /\b(legendado|leg|sub(?:title|titles)?)\b/.test(hint);
      const ok = ctx.audio === 'DUBLADO' ? isDub && !isSub : isSub && !isDub;
      if (!ok) {
        throw new Error(
          `animesbrasil: ${ctx.episodeUrl} áudio incompatível ou não comprovado para ${ctx.audio}`,
        );
      }
    }

    return {
      videos: [],
      iframes: [],
      cloudflare: false,
      playerTokens,
    };
  }

  parseBloggerTokens(html: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const match of html.matchAll(BLOGGER_TOKEN_RE)) {
      const normalized = match[0].replace(/^http:/i, 'https:');
      if (!seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
    }
    return out;
  }

  private async exists(
    url: string,
    expectedSlug: string,
    expectedEpisode: number,
  ): Promise<boolean> {
    try {
      const { response, dispatcher } = await fetchSafeRaw(
        url,
        {
          headers: {
            'user-agent': DEFAULT_UA,
            accept: 'text/html',
            referer: `${ANIMESBRASIL_HOST}/`,
          },
        },
        15_000,
      );
      try {
        await response.body?.cancel();
        if (response.status < 200 || response.status >= 400) return false;
        const finalUrl = response.url || url;
        if (!ANIMESBRASIL_HOST_RE.test(finalUrl)) return false;
        const m = finalUrl.match(
          /\/episodio\/([^/?#]+)-episodio-(\d+)(?:\/|$|\?|#)/i,
        );
        if (!m?.[1] || !m[2]) return false;
        return (
          m[1].toLowerCase() === expectedSlug.toLowerCase() &&
          Number(m[2]) === expectedEpisode
        );
      } finally {
        await dispatcher.close();
      }
    } catch {
      return false;
    }
  }

  private async get(
    url: string,
    ua: string,
  ): Promise<{ html: string; finalUrl: string }> {
    const { response, dispatcher } = await fetchSafeRaw(
      url,
      {
        headers: {
          'user-agent': ua,
          'accept-language': 'pt-BR,pt;q=0.9',
          accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          referer: `${ANIMESBRASIL_HOST}/`,
        },
      },
      20_000,
    );
    try {
      if (!response.ok) {
        throw new Error(`${url} retornou ${response.status}`);
      }
      return {
        html: await response.text(),
        finalUrl: response.url || url,
      };
    } finally {
      await dispatcher.close();
    }
  }

  async extract(page: Page): Promise<ScrapeEpisodeResult> {
    const videos = keepVideoUrls(await extractVideoElements(page));
    return {
      videos,
      iframes: await extractAllIframes(page),
      cloudflare: false,
    };
  }
}

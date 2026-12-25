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

const ANIMY_HOST = 'https://animy.net';
const ANIMY_HOST_RE = /^https?:\/\/(?:[^/?#]+\.)?animy\.net(?:[/?#]|$)/i;
const FERALSTREAM_M3U8_RE =
  /https?:\/\/feralstream\.animy\.net\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/gi;

const DEFAULT_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/**
 * Adapter animy.net — extração HTTP pura de streams HLS (feralstream.animy.net).
 *
 * URLs suportadas:
 *   - Temporada 1 (ou omitida): /anime/<slug>/episodio/<ep>/
 *   - Temporada >= 2:           /anime/<slug>/temporada-<season>/episodio/<ep>/
 *
 * O HTML da página já expõe o link direto `index.m3u8` em `feralstream.animy.net`,
 * sem necessidade de Playwright, bypass de anúncio ou player de terceiros compartilhado.
 */
@Injectable()
export class AnimyScrapeSource implements ScrapeSource {
  readonly id = 'animy';

  supports(url: string): boolean {
    return ANIMY_HOST_RE.test(url);
  }

  /** Slug local em ordem de tentativa: como está, sem sufixo dublado/legendado. */
  slugVariants(animeSlug: string): string[] {
    const stripped = animeSlug.replace(/-(?:dublado|legendado)(?:-\d+)?$/i, '');
    return [animeSlug, stripped].filter(
      (slug, i, all) => !!slug && all.indexOf(slug) === i,
    );
  }

  episodeUrl(
    animeSlug: string,
    episodeNumber: number,
    season: number = 1,
  ): string {
    if (season > 1) {
      return `${ANIMY_HOST}/anime/${animeSlug}/temporada-${season}/episodio/${episodeNumber}/`;
    }
    return `${ANIMY_HOST}/anime/${animeSlug}/episodio/${episodeNumber}/`;
  }

  templateUrls(query: EpisodeUrlQuery): string[] {
    const season = query.season ?? 1;
    const out: string[] = [];
    for (const slug of this.slugVariants(query.animeSlug)) {
      const primary = this.episodeUrl(slug, query.episodeNumber, season);
      if (!out.includes(primary)) out.push(primary);
      if (season > 1) {
        const withoutSeason = this.episodeUrl(slug, query.episodeNumber, 1);
        if (!out.includes(withoutSeason)) out.push(withoutSeason);
      }
    }
    return out;
  }

  async resolveEpisodeUrls(query: EpisodeUrlQuery): Promise<string[]> {
    const season = query.season ?? 1;
    for (const candidate of this.templateUrls(query)) {
      if (await this.exists(candidate)) return [candidate];
    }
    const fromPage = await this.episodeLinkFromAnimePage(
      query.animeSlug,
      query.episodeNumber,
      season,
    );
    return fromPage ? [fromPage] : [];
  }

  private async episodeLinkFromAnimePage(
    animeSlug: string,
    episodeNumber: number,
    season: number,
  ): Promise<string | null> {
    const linkRe =
      /href=["'](https?:\/\/animy\.net\/anime\/[^"']*?(?:\/temporada-(\d+))?\/episodio\/(\d+)\/?)["']/gi;
    for (const slug of this.slugVariants(animeSlug)) {
      let html: string;
      try {
        html = await this.get(`${ANIMY_HOST}/anime/${slug}/`, DEFAULT_UA);
      } catch {
        continue;
      }
      const candidates = [...html.matchAll(linkRe)].map((m) => ({
        url: m[1]!,
        s: m[2] ? Number(m[2]) : 1,
        ep: Number(m[3]),
      }));
      const hit = candidates.find(
        (c) => c.s === season && c.ep === episodeNumber,
      );
      if (hit) return hit.url;
    }
    return null;
  }

  async extractHttp(ctx: HttpExtractContext): Promise<ScrapeEpisodeResult> {
    let html: string;
    try {
      html = await this.get(ctx.episodeUrl, ctx.ua || DEFAULT_UA);
    } catch (err) {
      throw new Error(
        `animy: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }

    const videos = this.parseStreamUrls(html);
    if (videos.length === 0) {
      throw new Error(`animy: ${ctx.episodeUrl} sem stream HLS feralstream`);
    }

    return {
      videos,
      iframes: [],
      cloudflare: false,
    };
  }

  /** Extrai URLs HLS únicas de feralstream.animy.net do HTML da página. */
  parseStreamUrls(html: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const match of html.matchAll(FERALSTREAM_M3U8_RE)) {
      const cleaned = match[0].replace(/&amp;/g, '&').trim();
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
    return out;
  }

  private async exists(url: string): Promise<boolean> {
    const { response, dispatcher } = await fetchSafeRaw(
      url,
      {
        headers: {
          'user-agent': DEFAULT_UA,
          accept: 'text/html',
          referer: `${ANIMY_HOST}/`,
        },
      },
      15_000,
    );
    try {
      await response.body?.cancel();
      return response.status >= 200 && response.status < 400;
    } finally {
      await dispatcher.close();
    }
  }

  private async get(url: string, ua: string): Promise<string> {
    const { response, dispatcher } = await fetchSafeRaw(
      url,
      {
        headers: {
          'user-agent': ua,
          'accept-language': 'pt-BR,pt;q=0.9',
          accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          referer: `${ANIMY_HOST}/`,
        },
      },
      20_000,
    );
    try {
      if (!response.ok) {
        throw new Error(`${url} retornou ${response.status}`);
      }
      return await response.text();
    } finally {
      await dispatcher.close();
    }
  }

  /** Fallback Playwright (o caminho HTTP acima dispensa browser). */
  async extract(page: Page): Promise<ScrapeEpisodeResult> {
    const videos = keepVideoUrls(await extractVideoElements(page));
    return {
      videos,
      iframes: await extractAllIframes(page),
      cloudflare: false,
    };
  }
}

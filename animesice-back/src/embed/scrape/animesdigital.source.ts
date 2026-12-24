import { Injectable } from '@nestjs/common';
import type { Page } from 'playwright';
import { runRustScraper } from './rust-scraper';
import { fetchSafeRaw } from '@/common/ssrf';
import type {
  HttpExtractContext,
  ScrapeEpisodeResult,
  ScrapeSource,
} from './scrape-source.interface';
import {
  extractAllIframes,
  extractVideoElements,
  keepVideoUrls,
} from './extract';

const ANIMESDIGITAL_REFERER = 'https://animesdigital.org/';
const MEDIA_EXT_RE = /\.(?:m3u8|mp4)(?:$|[?#])/i;
const INLINE_MEDIA_RE =
  /https?:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:[^\s"'<>\\]*)/gi;
const ANIVIDEO_CDN_RE = /^https?:\/\/(?:[^/?#]+\.)?anivideo\.net\/cdn\//i;
const BG_MP4_IFRAME_RE =
  /^https?:\/\/(?:[^/?#]+\.)?animesdigital\.org\/.+\/bg\.mp4(?:$|[?#])/i;

/** Adapter for animesdigital.org pages with HLS, anivideo CDN and bg.mp4 iframes. */
@Injectable()
export class AnimesdigitalScrapeSource implements ScrapeSource {
  readonly id = 'animesdigital';

  supports(url: string): boolean {
    return /^https?:\/\/(?:[^/?#]+\.)?animesdigital\.org(?:[/?#]|$)/i.test(url);
  }

  async extractHttp(ctx: HttpExtractContext): Promise<ScrapeEpisodeResult> {
    const binary = process.env.ANIMESDIGITAL_RUST_BIN;
    if (binary) {
      const shadow = process.env.ANIMESDIGITAL_RUST_MODE === 'shadow';
      try {
        const result = await runRustScraper(binary, ctx);
        if (shadow) console.warn('[SCRAPE] Rust animesdigital', result);
        else {
          if (!result.videos.length && !result.playerTokens.length)
            throw new Error('Scraper Rust retornou resultado vazio.');
          return result;
        }
      } catch (error) {
        console.warn(
          `[SCRAPE] Rust animesdigital falhou; usando Node: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    const { response, dispatcher } = await fetchSafeRaw(
      ctx.episodeUrl,
      { headers: { 'user-agent': ctx.ua, accept: 'text/html' } },
      20_000,
    );
    let html: string;
    try {
      if (!response.ok)
        throw new Error(`${ctx.episodeUrl} retornou ${response.status}`);
      html = await response.text();
    } finally {
      await dispatcher.close();
    }

    const iframeSrcs = [...html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)]
      .map((m) => m[1]!.replace(/&amp;/g, '&').trim())
      .filter(Boolean);

    const videos = new Set<string>();
    const playerTokens = new Set<string>();

    for (const src of iframeSrcs) {
      let parsed: URL;
      try {
        parsed = new URL(src, ctx.episodeUrl);
      } catch {
        continue;
      }

      // 1) Compatibilidade com iframes antigos `?d=...m3u8` / `.mp4`.
      const dParam = parsed.searchParams.get('d');
      if (dParam && MEDIA_EXT_RE.test(dParam)) {
        videos.add(dParam);
        continue;
      }

      // 2) Iframe principal atual: `api.anivideo.net/cdn/v1.<token>?i=...` (JWPlayer).
      if (ANIVIDEO_CDN_RE.test(parsed.href)) {
        const resolved = await this.resolveAnivideoCdn(parsed.href, ctx.ua);
        for (const v of resolved) videos.add(v);
        if (resolved.length === 0) {
          // Player montado via JS/JWPlayer -> delega ao Playwright.
          playerTokens.add(parsed.href);
        }
        continue;
      }

      // 3) Iframe secundário: `animesdigital.org/<base64>/.../bg.mp4?p=2&q=...`.
      if (BG_MP4_IFRAME_RE.test(parsed.href)) {
        const resolved = await this.resolveBgMp4(parsed.href, ctx.ua);
        if (resolved) videos.add(resolved);
      }
    }

    return {
      videos: [...videos],
      iframes: [],
      cloudflare: false,
      playerTokens: [...playerTokens],
    };
  }

  private async resolveAnivideoCdn(
    iframeUrl: string,
    ua: string,
  ): Promise<string[]> {
    try {
      const { response, dispatcher } = await fetchSafeRaw(
        iframeUrl,
        {
          headers: {
            'user-agent': ua,
            accept:
              'text/html,application/xhtml+xml,application/javascript,*/*;q=0.8',
            referer: ANIMESDIGITAL_REFERER,
          },
        },
        20_000,
      );
      let body: string;
      try {
        if (!response.ok) return [];
        body = await response.text();
      } finally {
        await dispatcher.close();
      }
      const unescaped = body.replace(/\\\//g, '/').replace(/&amp;/g, '&');
      const found = [...unescaped.matchAll(INLINE_MEDIA_RE)].map((m) => m[0]);
      return [...new Set(found)];
    } catch {
      return [];
    }
  }

  private async resolveBgMp4(
    iframeUrl: string,
    ua: string,
  ): Promise<string | null> {
    try {
      const { response, dispatcher } = await fetchSafeRaw(
        iframeUrl,
        {
          headers: {
            'user-agent': ua,
            accept: 'video/*,application/vnd.apple.mpegurl,*/*;q=0.8',
            referer: ANIMESDIGITAL_REFERER,
            range: 'bytes=0-0',
          },
        },
        15_000,
      );
      try {
        await response.body?.cancel();
        if (!response.ok && response.status !== 206) return null;
        const finalUrl = response.url || iframeUrl;
        const contentType = response.headers.get('content-type') ?? '';
        if (
          /^video\//i.test(contentType) ||
          /mpegurl/i.test(contentType) ||
          MEDIA_EXT_RE.test(finalUrl)
        ) {
          return finalUrl;
        }
        return null;
      } finally {
        await dispatcher.close();
      }
    } catch {
      return null;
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

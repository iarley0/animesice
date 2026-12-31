import { Injectable } from '@nestjs/common';
import type { Page } from 'playwright';
import type {
  EpisodeUrlQuery,
  ScrapeEpisodeResult,
  ScrapeSource,
} from './scrape-source.interface';
import {
  extractAllIframes,
  extractVideoElements,
  keepVideoUrls,
} from './extract';

const NOEDEN_HOST = 'https://noeden.lol';
export const NOEDEN_HOST_RE =
  /^https?:\/\/(?:[^/?#]+\.)?noeden\.lol(?:[/?#]|$)/i;

/**
 * Adapter noeden.lol (Eden) — SPA React/Vite com rotas `/anime` e `/animes`.
 *
 * Usa o fluxo Playwright (`BrowserPool` + `waitForPlayerReady` + fallback
 * `extractEpisodeMedia` do `ScrapeService`) porque o HTML inicial da página
 * é um shell vazio (`<div id="root"></div>`) sem elementos de player.
 */
@Injectable()
export class NoedenScrapeSource implements ScrapeSource {
  readonly id = 'noeden';

  supports(url: string): boolean {
    return NOEDEN_HOST_RE.test(url);
  }

  slugVariants(animeSlug: string): string[] {
    const stripped = animeSlug.replace(/-(?:dublado|legendado)(?:-\d+)?$/i, '');
    return [animeSlug, stripped].filter(
      (slug, i, all) => !!slug && all.indexOf(slug) === i,
    );
  }

  animeUrl(animeSlug: string): string {
    return `${NOEDEN_HOST}/anime/${animeSlug}`;
  }

  templateUrls(query: EpisodeUrlQuery): string[] {
    return this.slugVariants(query.animeSlug).map((slug) =>
      this.animeUrl(slug),
    );
  }

  async extract(page: Page): Promise<ScrapeEpisodeResult> {
    const [videoEls, iframes] = await Promise.all([
      extractVideoElements(page),
      extractAllIframes(page),
    ]);
    const videos = keepVideoUrls(videoEls);
    return {
      videos,
      iframes,
      cloudflare: false,
    };
  }
}

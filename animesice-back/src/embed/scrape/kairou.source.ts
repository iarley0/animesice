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

const KAIROU_HOST = 'https://www.kairou.space';
export const KAIROU_HOST_RE =
  /^https?:\/\/(?:[^/?#]+\.)?kairou\.space(?:[/?#]|$)/i;

/**
 * Adapter kairou.space — SPA React/Vite com rotas `/anime/<id-slug>`.
 *
 * Usa o fluxo Playwright (`BrowserPool` + `waitForPlayerReady` + fallback
 * `extractEpisodeMedia` do `ScrapeService`) porque o HTML inicial da página
 * não contém os elementos de player nem as URLs de mídia.
 */
@Injectable()
export class KairouScrapeSource implements ScrapeSource {
  readonly id = 'kairou';

  supports(url: string): boolean {
    return KAIROU_HOST_RE.test(url);
  }

  slugVariants(animeSlug: string): string[] {
    const stripped = animeSlug.replace(/-(?:dublado|legendado)(?:-\d+)?$/i, '');
    return [animeSlug, stripped].filter(
      (slug, i, all) => !!slug && all.indexOf(slug) === i,
    );
  }

  animeUrl(animeSlug: string): string {
    return `${KAIROU_HOST}/anime/${animeSlug}`;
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

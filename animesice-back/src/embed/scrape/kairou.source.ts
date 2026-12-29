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

function parseEpisodeNumber(url: string): number | null {
  const m = url.match(/\/(?:episodio|ep)\/(\d+)(?:[/?#]|$)/i);
  if (m) return Number(m[1]);
  try {
    const u = new URL(url);
    const ep = u.searchParams.get('ep') ?? u.searchParams.get('episode');
    if (ep && /^\d+$/.test(ep)) return Number(ep);
  } catch {
    /* ignore */
  }
  return null;
}

function pageUrlOf(page: Page): string {
  const maybe = page as Page & { url?: () => string };
  return typeof maybe.url === 'function' ? maybe.url() : '';
}

/**
 * Adapter kairou.space — SPA React/Vite.
 *
 * Rotas públicas observadas:
 *  - página do anime: `/anime/<id-slug>`
 *  - episódio (SPA):  `/anime/<id-slug>/episodio/<n>`
 *
 * O player carrega mídia dinamicamente após interação; a extração usa o fluxo
 * Playwright (`waitForPlayerReady` + sniff de requests de mídia no ScrapeService)
 * e, quando a URL alvo é a página do anime, tenta abrir o episódio solicitado.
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

  episodeUrl(
    animeSlug: string,
    episodeNumber: number,
    _season: number = 1,
  ): string {
    return `${KAIROU_HOST}/anime/${animeSlug}/episodio/${episodeNumber}`;
  }

  templateUrls(query: EpisodeUrlQuery): string[] {
    const ep = query.episodeNumber;
    return this.slugVariants(query.animeSlug).flatMap((slug) => [
      this.episodeUrl(slug, ep),
      this.animeUrl(slug),
    ]);
  }

  async extract(page: Page): Promise<ScrapeEpisodeResult> {
    const episodeNumber = parseEpisodeNumber(pageUrlOf(page));

    // Em SPA, garante que o episódio alvo seja selecionado para disparar o
    // player/playback session (inclusive quando caímos na página do anime).
    if (episodeNumber != null) {
      await this.trySelectEpisode(page, episodeNumber);
      // dá tempo da SPA montar o player após a seleção
      const maybe = page as Page & {
        waitForTimeout?: (ms: number) => Promise<void>;
      };
      if (typeof maybe.waitForTimeout === 'function') {
        await maybe.waitForTimeout(1500).catch(() => undefined);
      }
    }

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

  private async trySelectEpisode(
    page: Page,
    episodeNumber: number,
  ): Promise<void> {
    try {
      const n = String(episodeNumber);
      const re = new RegExp(`\\b(?:epis[oó]dio|ep\\.?)\\s*0*${n}\\b`, 'i');
      const p = page as unknown as Record<string, unknown>;
      if (
        typeof p.getByRole !== 'function' ||
        typeof p.getByText !== 'function' ||
        typeof p.locator !== 'function'
      ) {
        return;
      }
      const candidates = [
        page.getByRole('button', { name: re }).first(),
        page.getByRole('link', { name: re }).first(),
        page
          .locator('a,button,[role="button"]')
          .filter({ hasText: re })
          .first(),
        page.getByText(re).first(),
      ];
      for (const loc of candidates) {
        try {
          if (await loc.isVisible({ timeout: 300 }).catch(() => false)) {
            await loc
              .click({ timeout: 2000, force: true })
              .catch(() => undefined);
            return;
          }
        } catch {
          /* seletor/DOM instável — tenta próximo */
        }
      }
    } catch {
      /* página mockada/DOM indisponível */
    }
  }
}

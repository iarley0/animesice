import { Injectable } from '@nestjs/common';
import type { AudioType } from '@prisma/client';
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
export const ANIMY_HOST_RE = /^https?:\/\/(?:[^/?#]+\.)?animy\.net(?:[/?#]|$)/i;
const FERALSTREAM_M3U8_RE =
  /https?:\/\/feralstream\.animy\.net\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/gi;

const DEFAULT_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface AnimyStreamEntry {
  url: string;
  label?: string;
  audio?: string;
}

/**
 * Adapter animy.net — extração HTTP pura de streams HLS (feralstream.animy.net).
 *
 * URLs suportadas:
 *   - Temporada 1 (ou omitida): /anime/<slug>/episodio/<ep>/
 *   - Temporada >= 2:           /anime/<slug>/temporada-<season>/episodio/<ep>/
 *
 * Mantido como fonte OPCIONAL (OPTIONAL_SOURCE_IDS): não entra no fluxo padrão
 * até que a conectividade da VPS seja confirmada.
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

  /**
   * Nunca faz fallback silencioso de temporada >= 2 para rota sem `/temporada-N/`:
   * se S2 não existe, não pode retornar S1 como se fosse S2.
   */
  templateUrls(query: EpisodeUrlQuery): string[] {
    const season = query.season ?? 1;
    const out: string[] = [];
    for (const slug of this.slugVariants(query.animeSlug)) {
      const candidate = this.episodeUrl(slug, query.episodeNumber, season);
      if (!out.includes(candidate)) out.push(candidate);
    }
    return out;
  }

  async resolveEpisodeUrls(query: EpisodeUrlQuery): Promise<string[]> {
    const season = query.season ?? 1;
    for (const candidate of this.templateUrls(query)) {
      if (await this.exists(candidate, season, query.episodeNumber)) {
        return [candidate];
      }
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

    const videos = this.selectStreams(html, ctx.episodeUrl, ctx.audio);
    if (videos.length === 0) {
      throw new Error(
        `animy: ${ctx.episodeUrl} sem stream HLS feralstream compatível`,
      );
    }

    return {
      videos,
      iframes: [],
      cloudflare: false,
    };
  }

  /**
   * Seleciona URLs HLS de feralstream.animy.net respeitando `audio` quando informado.
   * Quando há metadados explícitos de áudio (`streams` JSON com `audio`/`label` ou
   * slug/título indicando dublado/legendado), rejeita faixa incompatível.
   */
  selectStreams(html: string, episodeUrl: string, audio?: AudioType): string[] {
    const structured = this.parseStructuredStreams(html);
    if (structured.length > 0) {
      const filtered = audio
        ? structured.filter((entry) =>
            this.matchesAudio(
              `${entry.audio ?? ''} ${entry.label ?? ''} ${episodeUrl}`,
              audio,
            ),
          )
        : structured;
      return [...new Set(filtered.map((entry) => entry.url))];
    }

    const urls = this.parseStreamUrls(html);
    if (urls.length === 0) return [];
    if (!audio) return urls;

    const hint = this.extractPageAudioHint(html, episodeUrl);
    if (!hint) return [];
    return this.matchesAudio(hint, audio) ? urls : [];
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

  private parseStructuredStreams(html: string): AnimyStreamEntry[] {
    const out: AnimyStreamEntry[] = [];
    const blockRe = /"streams"\s*:\s*(\[[\s\S]*?\])/i;
    const match = html.match(blockRe);
    if (!match?.[1]) return out;
    try {
      const parsed: unknown = JSON.parse(match[1]);
      if (!Array.isArray(parsed)) return out;
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
        if (
          !rawUrl ||
          !/^https?:\/\/feralstream\.animy\.net\/.+\.m3u8(?:\?.*)?$/i.test(
            rawUrl,
          )
        ) {
          continue;
        }
        out.push({
          url: rawUrl.replace(/&amp;/g, '&'),
          label: typeof rec.label === 'string' ? rec.label : undefined,
          audio:
            typeof rec.audio === 'string'
              ? rec.audio
              : typeof rec.lang === 'string'
                ? rec.lang
                : undefined,
        });
      }
    } catch {
      return [];
    }
    return out;
  }

  private extractPageAudioHint(html: string, episodeUrl: string): string {
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return `${episodeUrl} ${titleMatch?.[1] ?? ''}`.trim();
  }

  private matchesAudio(raw: string, audio: AudioType): boolean {
    const normalized = raw
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const isDub = /\b(dublado|dub|pt[-_ ]?br|portugues)\b/.test(normalized);
    const isSub =
      /\b(legendado|leg|sub(?:title|titles)?|original|ja[-_ ]?jp|jp)\b/.test(
        normalized,
      );
    if (audio === 'DUBLADO') return isDub && !isSub;
    return isSub && !isDub;
  }

  private matchesExpectedEpisode(
    finalUrl: string,
    expectedSeason: number,
    expectedEpisode: number,
  ): boolean {
    if (!ANIMY_HOST_RE.test(finalUrl)) return false;
    const match = finalUrl.match(
      /\/anime\/[^/]+?(?:\/temporada-(\d+))?\/episodio\/(\d+)(?:\/|$|\?|#)/i,
    );
    if (!match) return false;
    const actualSeason = match[1] ? Number(match[1]) : 1;
    const actualEpisode = Number(match[2]);
    return actualSeason === expectedSeason && actualEpisode === expectedEpisode;
  }

  private async exists(
    url: string,
    expectedSeason: number,
    expectedEpisode: number,
  ): Promise<boolean> {
    try {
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
        if (response.status < 200 || response.status >= 400) return false;
        const finalUrl = response.url || url;
        return this.matchesExpectedEpisode(
          finalUrl,
          expectedSeason,
          expectedEpisode,
        );
      } finally {
        await dispatcher.close();
      }
    } catch {
      return false;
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

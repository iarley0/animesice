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

const NEOTOONS_HOST = 'https://neotoons.com.br';
const NEOTOONS_API = 'https://api.neotoons.com.br';
export const NEOTOONS_HOST_RE =
  /^https?:\/\/(?:[^/?#]+\.)?neotoons\.com\.br(?:[/?#]|$)/i;

const DEFAULT_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface NeoToonsEpisode {
  id?: string;
  number?: number;
  episodeNumber?: number;
}

interface NeoToonsSeason {
  number?: number;
  seasonNumber?: number;
  episodes?: NeoToonsEpisode[];
}

interface NeoToonsAnimeResponse {
  seasons?: NeoToonsSeason[];
  episodes?: NeoToonsEpisode[];
}

interface NeoToonsPlaybackResponse {
  streamUrl?: string;
  hlsUrl?: string;
  url?: string;
  audioTracks?: Array<{
    language?: string;
    lang?: string;
    url?: string;
    streamUrl?: string;
    hlsUrl?: string;
  }>;
}

/**
 * Adapter neotoons.com.br — usa a API pública oficial do catálogo e playback
 * (`api.neotoons.com.br/animes/<slug>` e `/animes/episodes/<uuid>/playback`).
 *
 * Não contorna proteções nem força acesso a CDNs bloqueados: apenas consulta
 * os endpoints públicos com `fetchSafeRaw`, valida host/temporada/episódio/faixa
 * de áudio e devolve manifestos `.m3u8` válidos.
 */
@Injectable()
export class NeotoonsScrapeSource implements ScrapeSource {
  readonly id = 'neotoons';

  supports(url: string): boolean {
    return NEOTOONS_HOST_RE.test(url);
  }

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
    return `${NEOTOONS_HOST}/animes/${animeSlug}/assistir?ep=${episodeNumber}&temporada=${season}`;
  }

  templateUrls(query: EpisodeUrlQuery): string[] {
    const season = query.season ?? 1;
    return this.slugVariants(query.animeSlug).map((slug) =>
      this.episodeUrl(slug, query.episodeNumber, season),
    );
  }

  async resolveEpisodeUrls(query: EpisodeUrlQuery): Promise<string[]> {
    const season = query.season ?? 1;
    for (const slug of this.slugVariants(query.animeSlug)) {
      const uuid = await this.findEpisodeUuid(
        slug,
        season,
        query.episodeNumber,
        query.ua || DEFAULT_UA,
      );
      if (uuid) {
        return [this.episodeUrl(slug, query.episodeNumber, season)];
      }
    }
    return [];
  }

  async extractHttp(ctx: HttpExtractContext): Promise<ScrapeEpisodeResult> {
    const parsed = this.parseEpisodeUrl(ctx.episodeUrl);
    if (!parsed) {
      throw new Error(`neotoons: URL de episódio inválida (${ctx.episodeUrl})`);
    }

    const ua = ctx.ua || DEFAULT_UA;
    const uuid = await this.findEpisodeUuid(
      parsed.slug,
      parsed.season,
      parsed.episode,
      ua,
    );
    if (!uuid) {
      throw new Error(
        `neotoons: episódio não encontrado (${parsed.slug} S${parsed.season}E${parsed.episode})`,
      );
    }

    const playback = await this.getJson<NeoToonsPlaybackResponse>(
      `${NEOTOONS_API}/animes/episodes/${encodeURIComponent(uuid)}/playback`,
      ua,
    );
    const videos = this.selectStreams(playback, ctx.audio);
    if (videos.length === 0) {
      throw new Error(
        `neotoons: sem manifesto HLS compatível para ${parsed.slug} S${parsed.season}E${parsed.episode}`,
      );
    }

    return { videos, iframes: [], cloudflare: false };
  }

  selectStreams(
    playback: NeoToonsPlaybackResponse,
    audio?: AudioType,
  ): string[] {
    const tracks = playback.audioTracks ?? [];
    if (tracks.length > 0 && audio) {
      const wantPt = audio === 'DUBLADO';
      const matching = tracks
        .filter((t) => {
          const lang = (t.language ?? t.lang ?? '').toLowerCase();
          return wantPt ? /^pt/.test(lang) : /^ja|^jp/.test(lang);
        })
        .map((t) => t.streamUrl ?? t.hlsUrl ?? t.url ?? '')
        .filter((u) => this.isValidHlsUrl(u));
      if (matching.length > 0) return [...new Set(matching)];
    }

    const candidates = [
      playback.streamUrl,
      playback.hlsUrl,
      playback.url,
      ...tracks.map((t) => t.streamUrl ?? t.hlsUrl ?? t.url),
    ].filter(
      (u): u is string => typeof u === 'string' && this.isValidHlsUrl(u),
    );

    if (audio && tracks.length > 0) {
      return [];
    }
    return [...new Set(candidates)];
  }

  private isValidHlsUrl(raw: string): boolean {
    try {
      const url = new URL(raw);
      return (
        (url.protocol === 'https:' || url.protocol === 'http:') &&
        /\.m3u8(?:$|\?)/i.test(url.pathname + url.search)
      );
    } catch {
      return false;
    }
  }

  private parseEpisodeUrl(
    rawUrl: string,
  ): { slug: string; season: number; episode: number } | null {
    if (!NEOTOONS_HOST_RE.test(rawUrl)) return null;
    try {
      const url = new URL(rawUrl);
      const match = url.pathname.match(/^\/animes\/([^/]+)\/assistir\/?$/i);
      const ep = Number(url.searchParams.get('ep'));
      const season = Number(url.searchParams.get('temporada') ?? '1');
      if (
        !match?.[1] ||
        !Number.isInteger(ep) ||
        ep < 1 ||
        !Number.isInteger(season) ||
        season < 1
      ) {
        return null;
      }
      return { slug: match[1], season, episode: ep };
    } catch {
      return null;
    }
  }

  private async findEpisodeUuid(
    slug: string,
    season: number,
    episode: number,
    ua: string,
  ): Promise<string | null> {
    let data: NeoToonsAnimeResponse;
    try {
      data = await this.getJson<NeoToonsAnimeResponse>(
        `${NEOTOONS_API}/animes/${encodeURIComponent(slug)}`,
        ua,
      );
    } catch {
      return null;
    }

    const seasons = data.seasons ?? [];
    if (seasons.length > 0) {
      const targetSeason = seasons.find(
        (s) => (s.seasonNumber ?? s.number ?? 1) === season,
      );
      const hit = targetSeason?.episodes?.find(
        (e) => (e.episodeNumber ?? e.number) === episode,
      );
      return typeof hit?.id === 'string' && hit.id ? hit.id : null;
    }

    if (season !== 1) return null;
    const hit = data.episodes?.find(
      (e) => (e.episodeNumber ?? e.number) === episode,
    );
    return typeof hit?.id === 'string' && hit.id ? hit.id : null;
  }

  private async getJson<T>(url: string, ua: string): Promise<T> {
    const { response, dispatcher } = await fetchSafeRaw(
      url,
      {
        headers: {
          'user-agent': ua,
          accept: 'application/json',
          origin: NEOTOONS_HOST,
          referer: `${NEOTOONS_HOST}/`,
        },
      },
      15_000,
    );
    try {
      if (!response.ok) {
        throw new Error(`${url} retornou ${response.status}`);
      }
      return (await response.json()) as T;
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

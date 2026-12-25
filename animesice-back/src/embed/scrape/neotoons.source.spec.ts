import type { Page } from 'playwright';
import { fetchSafeRaw } from '@/common/ssrf';
import { NeotoonsScrapeSource } from './neotoons.source';

jest.mock('@/common/ssrf', () => ({
  fetchSafeRaw: jest.fn(),
}));

const mockFetchSafeRaw = fetchSafeRaw as jest.MockedFunction<
  typeof fetchSafeRaw
>;

function makeJsonResponse(status: number, data: unknown) {
  return {
    response: {
      ok: status >= 200 && status < 300,
      status,
      json: jest.fn().mockResolvedValue(data),
    } as unknown as Response,
    dispatcher: {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as import('undici').Dispatcher,
  };
}

describe('NeotoonsScrapeSource', () => {
  const source = new NeotoonsScrapeSource();

  beforeEach(() => {
    mockFetchSafeRaw.mockReset();
  });

  it('supports only neotoons.com.br hosts', () => {
    expect(
      source.supports(
        'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=1&temporada=1',
      ),
    ).toBe(true);
    expect(source.supports('https://evil.com/?next=neotoons.com.br')).toBe(
      false,
    );
    expect(
      source.supports('https://neotoons.com.br.evil.com/animes/x/assistir'),
    ).toBe(false);
  });

  it('builds templateUrls with slugVariants and resolves UUIDs from seasons or flat episodes', async () => {
    expect(
      source.templateUrls({
        animeSlug: 'tokyo-ghoul-dublado',
        episodeNumber: 2,
        season: 2,
      }),
    ).toEqual([
      'https://neotoons.com.br/animes/tokyo-ghoul-dublado/assistir?ep=2&temporada=2',
      'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=2&temporada=2',
    ]);

    mockFetchSafeRaw.mockResolvedValueOnce(
      makeJsonResponse(200, {
        episodes: [{ id: 'flat-uuid-1', episodeNumber: 1 }],
      }),
    );
    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'tokyo-ghoul',
        episodeNumber: 1,
        season: 1,
      }),
    ).resolves.toEqual([
      'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=1&temporada=1',
    ]);

    mockFetchSafeRaw.mockResolvedValueOnce(
      makeJsonResponse(200, {
        episodes: [{ id: 'flat-uuid-1', episodeNumber: 1 }],
      }),
    );
    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'tokyo-ghoul',
        episodeNumber: 1,
        season: 2,
      }),
    ).resolves.toEqual([]);

    mockFetchSafeRaw.mockRejectedValueOnce(new Error('network error'));
    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'tokyo-ghoul',
        episodeNumber: 1,
        season: 1,
      }),
    ).resolves.toEqual([]);
  });

  it('resolves catalog UUID and selects requested audioTrack HLS manifest', async () => {
    mockFetchSafeRaw
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          seasons: [{ number: 1, episodes: [{ id: 'ep-uuid-1', number: 1 }] }],
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          audioTracks: [
            {
              language: 'pt-BR',
              streamUrl: 'https://cdn.neotoons.com.br/hls/dub/master.m3u8',
            },
            {
              language: 'ja-JP',
              streamUrl: 'https://cdn.neotoons.com.br/hls/sub/master.m3u8',
            },
          ],
        }),
      );

    const dub = await source.extractHttp({
      episodeUrl:
        'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=1&temporada=1',
      ua: 'test-ua',
      audio: 'DUBLADO',
    });
    expect(dub.videos).toEqual([
      'https://cdn.neotoons.com.br/hls/dub/master.m3u8',
    ]);
  });

  it('fails closed on invalid URL, missing UUID, non-HLS media, or audioTracks without URLs', async () => {
    await expect(
      source.extractHttp({
        episodeUrl: 'https://neotoons.com.br/invalid',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/URL de episódio inválida/i);

    mockFetchSafeRaw.mockResolvedValueOnce(makeJsonResponse(200, {}));
    await expect(
      source.extractHttp({
        episodeUrl:
          'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=99&temporada=1',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/episódio não encontrado/i);

    mockFetchSafeRaw
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          seasons: [{ number: 1, episodes: [{ id: 'ep-uuid-1', number: 1 }] }],
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          audioTracks: [
            {
              language: 'pt-BR',
            },
          ],
        }),
      );
    await expect(
      source.extractHttp({
        episodeUrl:
          'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=1&temporada=1',
        ua: 'test-ua',
        audio: 'DUBLADO',
      }),
    ).rejects.toThrow(/sem manifesto HLS/i);

    mockFetchSafeRaw
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          seasons: [{ number: 1, episodes: [{ id: 'ep-uuid-1', number: 1 }] }],
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse(200, {
          audioTracks: [
            {
              language: 'ja-JP',
              streamUrl: 'https://cdn.neotoons.com.br/cover.jpg',
            },
          ],
        }),
      );
    await expect(
      source.extractHttp({
        episodeUrl:
          'https://neotoons.com.br/animes/tokyo-ghoul/assistir?ep=1&temporada=1',
        ua: 'test-ua',
        audio: 'DUBLADO',
      }),
    ).rejects.toThrow(/sem manifesto HLS/i);
  });

  it('extract() fallback delegates to Playwright DOM helpers', async () => {
    const page = {
      isClosed: () => false,
      evaluate: jest.fn(async () => ['https://cdn.test/video.mp4']),
      $$eval: jest.fn(async () => ['https://cdn.test/embed']),
      frames: () => [],
    } as unknown as Page;
    const res = await source.extract(page);
    expect(res).toEqual({
      videos: ['https://cdn.test/video.mp4'],
      iframes: ['https://cdn.test/video.mp4'],
      cloudflare: false,
    });
  });
});

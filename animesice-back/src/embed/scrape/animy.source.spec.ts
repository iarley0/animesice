import { fetchSafeRaw } from '@/common/ssrf';
import { AnimyScrapeSource } from './animy.source';

jest.mock('@/common/ssrf', () => ({
  fetchSafeRaw: jest.fn(),
}));

const mockFetchSafeRaw = fetchSafeRaw as jest.MockedFunction<
  typeof fetchSafeRaw
>;

function makeResponse(status: number, body = '') {
  return {
    response: {
      ok: status >= 200 && status < 300,
      status,
      text: jest.fn().mockResolvedValue(body),
      body: { cancel: jest.fn().mockResolvedValue(undefined) },
    } as unknown as Response,
    dispatcher: {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as import('undici').Dispatcher,
  };
}

describe('AnimyScrapeSource', () => {
  const source = new AnimyScrapeSource();

  beforeEach(() => {
    mockFetchSafeRaw.mockReset();
  });

  it('supports only animy.net hosts', () => {
    expect(
      source.supports(
        'https://animy.net/anime/dark-machine-the-animation/episodio/11/',
      ),
    ).toBe(true);
    expect(
      source.supports(
        'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
      ),
    ).toBe(true);
    expect(
      source.supports('https://animesorion.cc/episodios/aoashi-2x24/'),
    ).toBe(false);
    expect(
      source.supports('https://animesland.net/episodios/sasaki-and-peeps-2x8/'),
    ).toBe(false);
  });

  it('builds templateUrls with and without season segment', () => {
    expect(
      source.templateUrls({
        animeSlug: 'dark-machine-the-animation',
        episodeNumber: 11,
        season: 1,
      }),
    ).toEqual([
      'https://animy.net/anime/dark-machine-the-animation/episodio/11/',
    ]);

    expect(
      source.templateUrls({
        animeSlug: 'sasaki-to-pii-chan',
        episodeNumber: 12,
        season: 2,
      }),
    ).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
      'https://animy.net/anime/sasaki-to-pii-chan/episodio/12/',
    ]);
  });

  it('preserves base slug and stripped audio suffix variants', () => {
    expect(
      source.templateUrls({
        animeSlug: 'sasaki-to-pii-chan-dublado',
        episodeNumber: 3,
        season: 1,
      }),
    ).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan-dublado/episodio/3/',
      'https://animy.net/anime/sasaki-to-pii-chan/episodio/3/',
    ]);
  });

  it('extracts deduplicated feralstream HLS URLs from sanitized fixture HTML', async () => {
    const html = `
      <html><head><title>DARK MACHINE: The Animation Episódio 11 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/BBB/index.m3u8"},{"url":"https://feralstream.animy.net/files/AAA/BBB/index.m3u8"}]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, html));

    const result = await source.extractHttp({
      episodeUrl:
        'https://animy.net/anime/dark-machine-the-animation/episodio/11/',
      ua: 'test-ua',
    });

    expect(result).toEqual({
      videos: ['https://feralstream.animy.net/files/AAA/BBB/index.m3u8'],
      iframes: [],
      cloudflare: false,
    });
  });

  it('throws when episode HTML has no feralstream HLS URL', async () => {
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(200, '<html><body><p>Aguarde...</p></body></html>'),
    );

    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/sem stream HLS feralstream/i);
  });

  it('throws on HTTP 404/403 responses', async () => {
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(404, 'Not Found'));

    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/999/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/404/);
  });

  it('falls back to anime page listing when template probe returns 404', async () => {
    const animePageHtml = `
      <a href="https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/">Ep 12</a>
    `;
    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(200, animePageHtml));

    const urls = await source.resolveEpisodeUrls({
      animeSlug: 'sasaki-to-pii-chan',
      episodeNumber: 12,
      season: 2,
    });

    expect(urls).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
    ]);
  });
});

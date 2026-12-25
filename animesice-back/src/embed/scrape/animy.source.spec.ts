import { fetchSafeRaw } from '@/common/ssrf';
import { sourceIdFromEpisodeUrl } from '@/watchtower/watchtower.types';
import { AnimyScrapeSource } from './animy.source';

jest.mock('@/common/ssrf', () => ({
  fetchSafeRaw: jest.fn(),
}));

const mockFetchSafeRaw = fetchSafeRaw as jest.MockedFunction<
  typeof fetchSafeRaw
>;

function makeResponse(status: number, body = '', url?: string) {
  return {
    response: {
      ok: status >= 200 && status < 300,
      status,
      url: url ?? '',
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

  it('supports only animy.net hosts with strict hostname boundary', () => {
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
    expect(source.supports('https://evil.com/?next=animy.net')).toBe(false);
    expect(source.supports('https://notanimy.net/anime/x/episodio/1/')).toBe(
      false,
    );
    expect(
      source.supports('https://animy.net.evil.com/anime/x/episodio/1/'),
    ).toBe(false);
    expect(
      sourceIdFromEpisodeUrl('https://evil.com/?next=animy.net'),
    ).toBeNull();
    expect(
      sourceIdFromEpisodeUrl('https://animy.net.evil.com/anime/x/episodio/1/'),
    ).toBeNull();
    expect(
      sourceIdFromEpisodeUrl(
        'https://animy.net/anime/dark-machine-the-animation/episodio/11/',
      ),
    ).toBe('animy');
  });

  it('does NOT fall back from season 2 to season 1 URL in templateUrls', () => {
    expect(
      source.templateUrls({
        animeSlug: 'sasaki-to-pii-chan',
        episodeNumber: 12,
        season: 2,
      }),
    ).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
    ]);
  });

  it('preserves base slug and stripped audio suffix variants without stripping title numbers', () => {
    expect(
      source.templateUrls({
        animeSlug: 'mob-psycho-100',
        episodeNumber: 1,
        season: 1,
      }),
    ).toEqual(['https://animy.net/anime/mob-psycho-100/episodio/1/']);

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

  // Restaurado de 587233f2: deduplicação de HLS
  it('extracts deduplicated feralstream HLS URLs from sanitized fixture HTML', async () => {
    const html = `
      <html><head><title>DARK MACHINE: The Animation Episódio 11 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/BBB/index.m3u8"},{"url":"https://feralstream.animy.net/files/AAA/BBB/index.m3u8"}]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        html,
        'https://animy.net/anime/dark-machine-the-animation/episodio/11/',
      ),
    );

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

  // Restaurado de 587233f2: erro sem stream feralstream
  it('throws when episode HTML has no feralstream HLS URL', async () => {
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        '<html><body><p>Aguarde...</p></body></html>',
        'https://animy.net/anime/sample/episodio/1/',
      ),
    );

    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/sem stream HLS feralstream/i);
  });

  // Restaurado de 587233f2: HTTP 404/403 na extração direta
  it('throws on HTTP 404 and 403 responses in extractHttp', async () => {
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(404, 'Not Found'));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/999/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/404/);

    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(403, 'Forbidden'));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/403/);
  });

  it('extracts matching audio stream when multiple tracks exist', async () => {
    const html = `
      <html><head><title>Sample Ep 1 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[
            {"url":"https://feralstream.animy.net/files/AAA/LEG/index.m3u8","audio":"Legendado"},
            {"url":"https://feralstream.animy.net/files/AAA/DUB/index.m3u8","audio":"Dublado"}
          ]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, html));
    const dub = await source.extractHttp({
      episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
      ua: 'test-ua',
      audio: 'DUBLADO',
    });
    expect(dub.videos).toEqual([
      'https://feralstream.animy.net/files/AAA/DUB/index.m3u8',
    ]);

    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, html));
    const leg = await source.extractHttp({
      episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
      ua: 'test-ua',
      audio: 'LEGENDADO',
    });
    expect(leg.videos).toEqual([
      'https://feralstream.animy.net/files/AAA/LEG/index.m3u8',
    ]);
  });

  it('parses structured streams with brackets and escaped quotes in labels, and fails closed on malformed JSON', async () => {
    const html = `
      <script>
        window.__DATA__ = {"streams":[
          {"url":"https://feralstream.animy.net/files/AAA/DUB/index.m3u8","label":"[HD] Dublado \\"PT-BR\\""},
          {"url":"https://feralstream.animy.net/files/AAA/LEG/index.m3u8","label":"[FHD] Legendado"}
        ]};
      </script>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, html));
    const dub = await source.extractHttp({
      episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
      ua: 'test-ua',
      audio: 'DUBLADO',
    });
    expect(dub.videos).toEqual([
      'https://feralstream.animy.net/files/AAA/DUB/index.m3u8',
    ]);

    const malformed = `
      <script>
        window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/DUB/index.m3u8", broken}]};
      </script>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, malformed));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
        audio: 'DUBLADO',
      }),
    ).rejects.toThrow(/compatível/i);
  });

  it('rejects mismatched or ambiguous audio when ctx.audio is requested', async () => {
    const dubOnlyHtml = `
      <html><head><title>Sample Dublado Ep 1 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/DUB/index.m3u8","audio":"Dublado"}]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, dubOnlyHtml));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
        audio: 'LEGENDADO',
      }),
    ).rejects.toThrow(/compatível/i);

    const unknownAudioHtml = `
      <html><head><title>Sample Ep 1 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/UNK/index.m3u8"}]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, unknownAudioHtml));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/sample/episodio/1/',
        ua: 'test-ua',
        audio: 'DUBLADO',
      }),
    ).rejects.toThrow(/compatível/i);
  });

  it('rejects soft-404 redirects to homepage or wrong episode in exists()', async () => {
    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(200, '', 'https://animy.net/'))
      .mockResolvedValueOnce(makeResponse(404));

    const urls = await source.resolveEpisodeUrls({
      animeSlug: 'sasaki-to-pii-chan',
      episodeNumber: 12,
      season: 2,
    });
    expect(urls).toEqual([]);
  });

  it('rejects redirect to another anime with same season/episode in extractHttp', async () => {
    const html = `
      <script>
        window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/OTHER/index.m3u8"}]};
      </script>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        html,
        'https://animy.net/anime/other-anime/temporada-2/episodio/12/',
      ),
    );

    await expect(
      source.extractHttp({
        episodeUrl:
          'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/redirecionou para destino inválido/i);
  });

  it('ignores sidebar links from other animes in episodeLinkFromAnimePage', async () => {
    const htmlWithSidebar = `
      <aside>
        <a href="https://animy.net/anime/other-anime/temporada-2/episodio/12/">Relacionado</a>
      </aside>
      <main>
        <a href="https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/">Ep 12</a>
      </main>
    `;
    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(200, htmlWithSidebar));

    const urls = await source.resolveEpisodeUrls({
      animeSlug: 'sasaki-to-pii-chan',
      episodeNumber: 12,
      season: 2,
    });
    expect(urls).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
    ]);

    const onlyWrongHtml = `
      <aside>
        <a href="https://animy.net/anime/other-anime/temporada-2/episodio/12/">Relacionado</a>
      </aside>
    `;
    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(200, onlyWrongHtml));

    const empty = await source.resolveEpisodeUrls({
      animeSlug: 'sasaki-to-pii-chan',
      episodeNumber: 12,
      season: 2,
    });
    expect(empty).toEqual([]);
  });

  it('treats network timeout in exists() as miss so fallback continues', async () => {
    const animePageHtml = `
      <a href="https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/">Ep 12</a>
    `;
    mockFetchSafeRaw
      .mockRejectedValueOnce(new Error('timeout'))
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

  it('resolves relative catalog links against animy.net preserving slug, season, and episode', async () => {
    const htmlWithRelativeLinks = `
      <a href="/anime/other-anime/temporada-2/episodio/12/">Outro</a>
      <a href="/anime/sasaki-to-pii-chan/temporada-2/episodio/12/">Ep 12</a>
    `;
    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(200, htmlWithRelativeLinks));

    const urls = await source.resolveEpisodeUrls({
      animeSlug: 'sasaki-to-pii-chan',
      episodeNumber: 12,
      season: 2,
    });
    expect(urls).toEqual([
      'https://animy.net/anime/sasaki-to-pii-chan/temporada-2/episodio/12/',
    ]);
  });

  it('does not treat generic word "original" in title as LEGENDADO audio metadata', async () => {
    const html = `
      <html><head><title>Anime Original Episódio 1 | animy</title></head>
      <body>
        <script>
          window.__DATA__ = {"streams":[{"url":"https://feralstream.animy.net/files/AAA/UNK/index.m3u8"}]};
        </script>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(200, html));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animy.net/anime/anime-original/episodio/1/',
        ua: 'test-ua',
        audio: 'LEGENDADO',
      }),
    ).rejects.toThrow(/compatível/i);
  });
});

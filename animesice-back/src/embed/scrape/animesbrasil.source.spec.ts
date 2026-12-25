import type { Page } from 'playwright';
import { fetchSafeRaw } from '@/common/ssrf';
import { AnimesbrasilScrapeSource } from './animesbrasil.source';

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

describe('AnimesbrasilScrapeSource', () => {
  const source = new AnimesbrasilScrapeSource();

  beforeEach(() => {
    mockFetchSafeRaw.mockReset();
  });

  it('supports only animesbrasil.me and rejects animesbrasilonline or spoofed hosts', () => {
    expect(
      source.supports(
        'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
      ),
    ).toBe(true);
    expect(
      source.supports('https://animesbrasilonline.com/episodio/x-episodio-1'),
    ).toBe(false);
    expect(source.supports('https://evil.com/?next=animesbrasil.me')).toBe(
      false,
    );
    expect(
      source.supports('https://animesbrasil.me.evil.com/episodio/x-episodio-1'),
    ).toBe(false);
  });

  it('builds templateUrls with slugVariants for season 1 and fails closed on season > 1', async () => {
    expect(
      source.templateUrls({
        animeSlug: 'toaru-anbu-no-item-dublado',
        episodeNumber: 11,
        season: 1,
      }),
    ).toEqual([
      'https://animesbrasil.me/episodio/toaru-anbu-no-item-dublado-episodio-11',
      'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
    ]);
    expect(
      source.templateUrls({
        animeSlug: 'toaru-anbu-no-item',
        episodeNumber: 11,
        season: 2,
      }),
    ).toEqual([]);
    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'toaru-anbu-no-item',
        episodeNumber: 11,
        season: 2,
      }),
    ).resolves.toEqual([]);
  });

  it('resolves valid episode URL and rejects redirects, 404, wrong slug/episode, or network errors', async () => {
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        '',
        'https://animesbrasil.me/episodio/toaru-episodio-11',
      ),
    );
    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'toaru',
        episodeNumber: 11,
        season: 1,
      }),
    ).resolves.toEqual(['https://animesbrasil.me/episodio/toaru-episodio-11']);

    mockFetchSafeRaw
      .mockResolvedValueOnce(makeResponse(404))
      .mockResolvedValueOnce(makeResponse(200, '', 'https://evil.com/x'))
      .mockResolvedValueOnce(
        makeResponse(
          200,
          '',
          'https://animesbrasil.me/episodio/other-episodio-11',
        ),
      )
      .mockRejectedValueOnce(new Error('timeout'));

    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'toaru-dublado',
        episodeNumber: 11,
        season: 1,
      }),
    ).resolves.toEqual([]);

    await expect(
      source.resolveEpisodeUrls({
        animeSlug: 'toaru-dublado',
        episodeNumber: 11,
        season: 1,
      }),
    ).resolves.toEqual([]);
  });

  it('extracts deduplicated Blogger playerTokens and normalizes http to https', async () => {
    const html = `
      <html><head><title>Toaru Anbu no Item Episódio 11</title></head>
      <body>
        <iframe src="http://www.blogger.com/video.g?token=TOKEN_ABC_123"></iframe>
        <iframe src="https://www.blogger.com/video.g?token=TOKEN_ABC_123"></iframe>
      </body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        html,
        'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
      ),
    );
    const res = await source.extractHttp({
      episodeUrl:
        'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
      ua: 'test-ua',
    });
    expect(res.playerTokens).toEqual([
      'https://www.blogger.com/video.g?token=TOKEN_ABC_123',
    ]);
  });

  it('rejects disallowed host, HTTP error, redirect to homepage, or page without Blogger token', async () => {
    await expect(
      source.extractHttp({
        episodeUrl: 'https://evil.com/episodio/x-episodio-1',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/host não permitido/i);

    mockFetchSafeRaw.mockResolvedValueOnce(makeResponse(500, 'err'));
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animesbrasil.me/episodio/x-episodio-1',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/500/);

    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(200, '<html></html>', 'https://animesbrasil.me/'),
    );
    await expect(
      source.extractHttp({
        episodeUrl:
          'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/destino inválido/i);

    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        '<html><img src="thumb.jpg"/></html>',
        'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
      ),
    );
    await expect(
      source.extractHttp({
        episodeUrl:
          'https://animesbrasil.me/episodio/toaru-anbu-no-item-episodio-11',
        ua: 'test-ua',
      }),
    ).rejects.toThrow(/sem token Blogger/i);
  });

  it('enforces explicit audio metadata for DUBLADO, LEGENDADO, and ambiguous titles', async () => {
    const dubHtml = `
      <html><head><title>Toaru Dublado Episódio 11</title></head>
      <body><iframe src="https://www.blogger.com/video.g?token=TOKEN_DUB"></iframe></body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        dubHtml,
        'https://animesbrasil.me/episodio/toaru-episodio-11',
      ),
    );
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animesbrasil.me/episodio/toaru-episodio-11',
        ua: 'test-ua',
        audio: 'DUBLADO',
      }),
    ).resolves.toMatchObject({
      playerTokens: ['https://www.blogger.com/video.g?token=TOKEN_DUB'],
    });

    const legHtml = `
      <html><head><title>Toaru Legendado Episódio 11</title></head>
      <body><iframe src="https://www.blogger.com/video.g?token=TOKEN_LEG"></iframe></body></html>
    `;
    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        legHtml,
        'https://animesbrasil.me/episodio/toaru-episodio-11',
      ),
    );
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animesbrasil.me/episodio/toaru-episodio-11',
        ua: 'test-ua',
        audio: 'LEGENDADO',
      }),
    ).resolves.toMatchObject({
      playerTokens: ['https://www.blogger.com/video.g?token=TOKEN_LEG'],
    });

    mockFetchSafeRaw.mockResolvedValueOnce(
      makeResponse(
        200,
        dubHtml,
        'https://animesbrasil.me/episodio/toaru-episodio-11',
      ),
    );
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animesbrasil.me/episodio/toaru-episodio-11',
        ua: 'test-ua',
        audio: 'LEGENDADO',
      }),
    ).rejects.toThrow(/áudio incompatível/i);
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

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

  it('extracts deduplicated Blogger playerTokens from episode HTML', async () => {
    const html = `
      <html><head><title>Toaru Anbu no Item Episódio 11</title></head>
      <body>
        <iframe src="https://www.blogger.com/video.g?token=TOKEN_ABC_123"></iframe>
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

  it('rejects redirect to homepage or page without Blogger token', async () => {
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

  it('fails closed on season > 1 since route does not encode season', async () => {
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

  it('enforces explicit audio metadata when ctx.audio is requested', async () => {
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
});

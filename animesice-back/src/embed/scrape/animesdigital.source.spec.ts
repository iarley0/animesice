import { AnimesdigitalScrapeSource } from './animesdigital.source';
import { fetchSafeRaw } from '@/common/ssrf';
import { runRustScraper } from './rust-scraper';

jest.mock('@/common/ssrf', () => ({ fetchSafeRaw: jest.fn() }));
jest.mock('./rust-scraper', () => ({ runRustScraper: jest.fn() }));

describe('AnimesdigitalScrapeSource', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.ANIMESDIGITAL_RUST_BIN;
    delete process.env.ANIMESDIGITAL_RUST_MODE;
  });

  it('usa o binário Rust quando ANIMESDIGITAL_RUST_BIN está setado', async () => {
    const source = new AnimesdigitalScrapeSource();
    process.env.ANIMESDIGITAL_RUST_BIN = '/bin/rust';
    (runRustScraper as jest.Mock).mockResolvedValue({
      videos: ['https://cdn.example/hls/rust.m3u8'],
      iframes: [],
      cloudflare: false,
      playerTokens: [],
    });
    const ctx = {
      episodeUrl: 'https://animesdigital.org/video/a/138903/',
      ua: 'test',
    };
    await expect(source.extractHttp(ctx)).resolves.toMatchObject({
      videos: ['https://cdn.example/hls/rust.m3u8'],
    });
    expect(runRustScraper).toHaveBeenCalledWith('/bin/rust', ctx);
    expect(fetchSafeRaw).not.toHaveBeenCalled();
    delete process.env.ANIMESDIGITAL_RUST_BIN;
  });

  it('cai para o Node quando o Rust falha', async () => {
    const source = new AnimesdigitalScrapeSource();
    process.env.ANIMESDIGITAL_RUST_BIN = '/bin/rust';
    (runRustScraper as jest.Mock).mockRejectedValue(new Error('boom'));
    (fetchSafeRaw as jest.Mock).mockResolvedValue({
      response: {
        ok: true,
        status: 200,
        text: async () =>
          '<iframe src="https://api.anivideo.net/videohls.php?d=https://cdn.example/node.m3u8"></iframe>',
      },
      dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
    });
    await expect(
      source.extractHttp({
        episodeUrl: 'https://animesdigital.org/video/a/1/',
        ua: 'test',
      }),
    ).resolves.toMatchObject({ videos: ['https://cdn.example/node.m3u8'] });
    delete process.env.ANIMESDIGITAL_RUST_BIN;
  });
  it('extrai HLS do parâmetro d sem depender do slug AnimeSice', async () => {
    const dispatcher = { close: jest.fn().mockResolvedValue(undefined) };
    (fetchSafeRaw as jest.Mock).mockResolvedValue({
      response: {
        ok: true,
        status: 200,
        text: async () =>
          '<iframe src="https://api.anivideo.net/videohls.php?d=https://cdn.example/witch-watch/1.m3u8"></iframe>',
      },
      dispatcher,
    });
    const source = new AnimesdigitalScrapeSource();
    const result = await source.extractHttp({
      episodeUrl: 'https://animesdigital.org/video/a/138903/',
      ua: 'test',
    });
    expect(result.videos).toEqual(['https://cdn.example/witch-watch/1.m3u8']);
    expect(source.supports('https://animesdigital.org/video/a/138903/')).toBe(
      true,
    );
  });

  it('segue iframe api.anivideo.net/cdn com Referer e extrai m3u8/mp4', async () => {
    const episodeHtml = `
      <iframe class="metaframe rptss no-lazy" src="https://api.anivideo.net/cdn/v1.sanitizedToken?i=1"></iframe>
      <iframe src="https://animesdigital.org/YWJj/10/bg.mp4?p=2&amp;q=720"></iframe>
    `;
    (fetchSafeRaw as jest.Mock)
      .mockResolvedValueOnce({
        response: {
          ok: true,
          status: 200,
          text: async () => episodeHtml,
        },
        dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
      })
      .mockResolvedValueOnce({
        response: {
          ok: true,
          status: 200,
          text: async () =>
            'jwplayer("v").setup({file:"https:\\/\\/cdn.example\\/hls\\/ep.m3u8"});',
        },
        dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
      })
      .mockResolvedValueOnce({
        response: {
          ok: true,
          status: 206,
          url: 'https://cdn.example/video/bg.mp4',
          headers: { get: () => 'video/mp4' },
          body: { cancel: jest.fn().mockResolvedValue(undefined) },
        },
        dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
      });

    const source = new AnimesdigitalScrapeSource();
    const result = await source.extractHttp({
      episodeUrl: 'https://animesdigital.org/video/a/125224',
      ua: 'test',
    });

    expect(result.videos).toEqual([
      'https://cdn.example/hls/ep.m3u8',
      'https://cdn.example/video/bg.mp4',
    ]);
    expect(result.playerTokens).toEqual([]);
    expect(fetchSafeRaw).toHaveBeenNthCalledWith(
      2,
      'https://api.anivideo.net/cdn/v1.sanitizedToken?i=1',
      expect.objectContaining({
        headers: expect.objectContaining({
          referer: 'https://animesdigital.org/',
        }),
      }),
      expect.any(Number),
    );
  });

  it('devolve api.anivideo.net/cdn em playerTokens quando HTML não traz mídia direta', async () => {
    (fetchSafeRaw as jest.Mock)
      .mockResolvedValueOnce({
        response: {
          ok: true,
          status: 200,
          text: async () =>
            '<iframe class="metaframe rptss no-lazy" src="https://api.anivideo.net/cdn/v1.tok?i=2"></iframe>',
        },
        dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
      })
      .mockResolvedValueOnce({
        response: {
          ok: true,
          status: 200,
          text: async () => '<script>/* JWPlayer via JS */</script>',
        },
        dispatcher: { close: jest.fn().mockResolvedValue(undefined) },
      });

    const source = new AnimesdigitalScrapeSource();
    const result = await source.extractHttp({
      episodeUrl: 'https://animesdigital.org/video/a/125224',
      ua: 'test',
    });

    expect(result.videos).toEqual([]);
    expect(result.playerTokens).toEqual([
      'https://api.anivideo.net/cdn/v1.tok?i=2',
    ]);
  });
});

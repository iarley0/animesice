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

  it('rejects non-HLS fake media and missing audioTrack when audio is specified', async () => {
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
});

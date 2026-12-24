import { parseDooplayOptions, resolveDooplayPlayers } from './dooplay';
import { fetchSafeRaw } from '@/common/ssrf';
import type { Dispatcher } from 'undici';

jest.mock('@/common/ssrf', () => ({
  fetchSafeRaw: jest.fn(),
}));

const mockedFetchSafeRaw = fetchSafeRaw as jest.MockedFunction<
  typeof fetchSafeRaw
>;

function mockJson(body: unknown, status = 200): Dispatcher {
  const dispatcher = {
    close: jest.fn().mockResolvedValue(undefined),
  } as unknown as Dispatcher;
  mockedFetchSafeRaw.mockResolvedValueOnce({
    response: {
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(body),
    } as Response,
    dispatcher,
  });
  return dispatcher;
}

describe('dooplay helper', () => {
  beforeEach(() => {
    mockedFetchSafeRaw.mockReset();
  });

  it('parseDooplayOptions extrai e deduplica opções válidas', () => {
    const html = `
      <ul>
        <li id='player-option-1' class='dooplay_player_option on' data-type='tv' data-post='1234' data-nume='1'></li>
        <li class="dooplay_player_option" data-post="1234" data-nume="2" data-type="movie"></li>
        <li class="dooplay_player_option" data-post="1234" data-nume="1" data-type="tv"></li>
        <li class="dooplay_player_option" data-post="bad/id" data-nume="1" data-type="tv"></li>
      </ul>
    `;
    expect(parseDooplayOptions(html)).toEqual([
      { post: '1234', nume: '1', type: 'tv' },
      { post: '1234', nume: '2', type: 'movie' },
    ]);
  });

  it('resolveDooplayPlayers consulta wp-json/dooplayer/v2 com Referer e classifica embeds', async () => {
    const episodeUrl =
      'https://animesonline.cloud/episodio/exemplo-episodio-1/';
    const html = `
      <li class="dooplay_player_option" data-post="42" data-nume="1" data-type="tv"></li>
      <li class="dooplay_player_option" data-post="42" data-nume="2" data-type="tv"></li>
      <li class="dooplay_player_option" data-post="42" data-nume="3" data-type="tv"></li>
    `;
    const d1 = mockJson({ embed_url: 'https://cdn.example/video/1.mp4' });
    const d2 = mockJson({
      embed_url:
        '<iframe src="https://www.blogger.com/video.g?token=tok123&amp;x=1"></iframe>',
    });
    const d3 = mockJson({ embed_url: 'https://csst.online/embed/999/' });

    const result = await resolveDooplayPlayers(episodeUrl, html, 'UA-TEST');

    expect(result).toEqual({
      videos: ['https://cdn.example/video/1.mp4'],
      playerTokens: ['https://www.blogger.com/video.g?token=tok123&x=1'],
      embedUrls: [
        'https://cdn.example/video/1.mp4',
        'https://www.blogger.com/video.g?token=tok123&x=1',
        'https://csst.online/embed/999/',
      ],
    });
    expect(mockedFetchSafeRaw).toHaveBeenNthCalledWith(
      1,
      'https://animesonline.cloud/wp-json/dooplayer/v2/42/tv/1',
      expect.objectContaining({
        headers: expect.objectContaining({
          referer: episodeUrl,
          'user-agent': 'UA-TEST',
        }),
      }),
      25_000,
    );
    expect(d1.close).toHaveBeenCalled();
    expect(d2.close).toHaveBeenCalled();
    expect(d3.close).toHaveBeenCalled();
  });

  it('resolveDooplayPlayers isola falha de uma opção e continua nas próximas', async () => {
    const html = `
      <li class="dooplay_player_option" data-post="7" data-nume="1" data-type="tv"></li>
      <li class="dooplay_player_option" data-post="7" data-nume="2" data-type="tv"></li>
    `;
    mockedFetchSafeRaw.mockRejectedValueOnce(new Error('timeout'));
    mockJson({ embed_url: 'https://cdn.example/live.m3u8' });

    const result = await resolveDooplayPlayers(
      'https://topanimes.net/episodio/x-episodio-1/',
      html,
      'UA',
    );
    expect(result.videos).toEqual(['https://cdn.example/live.m3u8']);
  });
});

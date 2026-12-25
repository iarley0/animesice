import {
  OPTIONAL_SOURCE_IDS,
  SOURCE_IDS,
  getActiveSourceIds,
  sourceIdFromEpisodeUrl,
} from './watchtower.types';

describe('sourceIdFromEpisodeUrl hostname boundaries', () => {
  it.each([
    ['https://meusanimes.blog/e/naruto-episodio-1/', 'meusanimes'],
    ['https://meusdoramas.club/e/naruto-episodio-1/', 'meusanimes'],
    ['https://animesonlinecc.to/episodio/naruto-episodio-1/', 'animesonline'],
    ['https://animesonline.cloud/episodio/naruto-episodio-1', 'animesonline'],
    ['https://animesdigital.org/video/a/1/naruto', 'animesdigital'],
    ['https://topanimes.net/episodio/naruto-episodio-1/', 'topanimes'],
    ['https://animesorion.cc/episodios/naruto-1x1/', 'animesorion'],
    ['https://animexhd.xyz/episodios/naruto-1x1/', 'animesorion'],
    ['https://animy.net/anime/naruto/episodio/1/', 'animy'],
    ['https://animefire.io/animes/naruto/1', 'animefire'],
  ])('matches legitimate host %s -> %s', (url, expected) => {
    expect(sourceIdFromEpisodeUrl(url)).toBe(expected);
  });

  it.each([
    'https://evil.com/?next=topanimes.net',
    'https://evil.com/meusanimes.blog/e/1/',
    'https://topanimes.net.evil.com/episodio/naruto-episodio-1/',
    'https://notanimesorion.cc/episodios/naruto-1x1/',
    'https://animesdigital.org.evil.com/video/1',
    'https://animy.net.evil.com/anime/naruto/episodio/1/',
  ])('rejects spoofed host/query/path %s', (url) => {
    expect(sourceIdFromEpisodeUrl(url)).toBeNull();
  });

  it('keeps animy optional and outside default SOURCE_IDS', () => {
    expect(SOURCE_IDS).not.toContain('animy');
    expect(OPTIONAL_SOURCE_IDS).toContain('animy');
  });

  it('enforces unified active source selection policy (excludes topanimes/animy and gates animesdigital)', () => {
    const prev = process.env.ANIMESDIGITAL_ENABLED;
    try {
      delete process.env.ANIMESDIGITAL_ENABLED;
      expect(getActiveSourceIds()).toEqual([
        'meusanimes',
        'animesonline',
        'animesorion',
        'neotoons',
        'animesbrasil',
      ]);

      process.env.ANIMESDIGITAL_ENABLED = 'true';
      expect(getActiveSourceIds()).toEqual([
        'meusanimes',
        'animesonline',
        'animesdigital',
        'animesorion',
        'neotoons',
        'animesbrasil',
      ]);
    } finally {
      if (prev === undefined) {
        delete process.env.ANIMESDIGITAL_ENABLED;
      } else {
        process.env.ANIMESDIGITAL_ENABLED = prev;
      }
    }
  });
});

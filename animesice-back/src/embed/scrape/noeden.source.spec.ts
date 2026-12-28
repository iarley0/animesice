import type { Page } from 'playwright';
import { NoedenScrapeSource } from './noeden.source';

jest.mock('./extract', () => ({
  extractVideoElements: jest.fn(),
  extractAllIframes: jest.fn(),
  keepVideoUrls: jest.fn((urls: string[]) =>
    urls.filter((u) => /\.(?:mp4|m3u8)(?:$|\?|#)/i.test(u)),
  ),
}));

import { extractAllIframes, extractVideoElements } from './extract';

const mockedExtractVideoElements = extractVideoElements as jest.MockedFunction<
  typeof extractVideoElements
>;
const mockedExtractAllIframes = extractAllIframes as jest.MockedFunction<
  typeof extractAllIframes
>;

describe('NoedenScrapeSource', () => {
  const source = new NoedenScrapeSource();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reconhece URLs do noeden.lol', () => {
    expect(source.supports('https://noeden.lol/anime/one-piece')).toBe(true);
    expect(source.supports('https://www.noeden.lol/animes/naruto')).toBe(true);
    expect(source.supports('https://example.com/anime/one-piece')).toBe(false);
  });

  it('gera templateUrls removendo sufixos de audio', () => {
    expect(
      source.templateUrls({
        animeSlug: 'one-piece-dublado',
        episodeNumber: 1,
      }),
    ).toEqual([
      'https://noeden.lol/anime/one-piece-dublado',
      'https://noeden.lol/anime/one-piece',
    ]);
  });

  it('extrai videos validos e iframes da pagina', async () => {
    mockedExtractVideoElements.mockResolvedValue([
      'https://cdn.noeden.lol/stream/ep1.m3u8',
      'https://cdn.noeden.lol/poster.jpg',
    ]);
    mockedExtractAllIframes.mockResolvedValue([
      'https://player.example.com/embed/123',
    ]);

    const result = await source.extract({} as Page);
    expect(result).toEqual({
      videos: ['https://cdn.noeden.lol/stream/ep1.m3u8'],
      iframes: ['https://player.example.com/embed/123'],
      cloudflare: false,
    });
  });
});

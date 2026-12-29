import type { Page } from 'playwright';
import { KairouScrapeSource } from './kairou.source';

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

describe('KairouScrapeSource', () => {
  const source = new KairouScrapeSource();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reconhece URLs do kairou.space', () => {
    expect(source.supports('https://www.kairou.space/anime/21-one-piece')).toBe(
      true,
    );
    expect(source.supports('https://kairou.space/anime/21-one-piece')).toBe(
      true,
    );
    expect(source.supports('https://example.com/anime/21-one-piece')).toBe(
      false,
    );
  });

  it('gera templateUrls removendo sufixos de audio e apontando para episodio', () => {
    expect(
      source.templateUrls({
        animeSlug: '21-one-piece-dublado',
        episodeNumber: 5,
      }),
    ).toEqual([
      'https://www.kairou.space/anime/21-one-piece-dublado/episodio/5',
      'https://www.kairou.space/anime/21-one-piece-dublado',
      'https://www.kairou.space/anime/21-one-piece/episodio/5',
      'https://www.kairou.space/anime/21-one-piece',
    ]);
  });

  it('extrai videos validos e iframes da pagina', async () => {
    mockedExtractVideoElements.mockResolvedValue([
      'https://cdn.kairou.space/stream/ep1.m3u8',
      'https://cdn.kairou.space/poster.jpg',
    ]);
    mockedExtractAllIframes.mockResolvedValue([
      'https://player.example.com/embed/123',
    ]);

    const page = {
      url: () => 'https://www.kairou.space/anime/21-one-piece/episodio/1',
    } as unknown as Page;

    const result = await source.extract(page);
    expect(result).toEqual({
      videos: ['https://cdn.kairou.space/stream/ep1.m3u8'],
      iframes: ['https://player.example.com/embed/123'],
      cloudflare: false,
    });
  });
});

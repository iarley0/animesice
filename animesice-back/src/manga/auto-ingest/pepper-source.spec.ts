import {
  decodeHtmlEntities,
  lowResVariantUrl,
  parsePepperEpisodeList,
  parsePepperEpisodePage,
} from './pepper-source';

const LIST_HTML = `
  <a href="https://www.peppercarrot.com/pt/webcomic/ep05_Special-holiday-episode.html">5</a>
  <a href="/pt/webcomic/ep04_Genius-idea.html">4</a>
  <a href="https://www.peppercarrot.com/pt/webcomic/ep05_Special-holiday-episode.html">dup</a>
  <a href="https://www.peppercarrot.com/en/webcomic/ep06_Other-language.html">en</a>
  <a href="https://www.peppercarrot.com/pt/webcomic/ep00_Not-real.html">0</a>
  <a href="https://www.peppercarrot.com/pt/webcomics/peppercarrot.html">index</a>
`;

describe('parsePepperEpisodeList', () => {
  it('extracts numbered episodes for the site language, deduped and sorted', () => {
    const episodes = parsePepperEpisodeList(LIST_HTML, 'pt');
    expect(episodes.map((e) => e.number)).toEqual([4, 5]);
    expect(episodes[1]).toEqual({
      number: 5,
      file: 'ep05_Special-holiday-episode.html',
      dir: 'ep05_Special-holiday-episode',
      url: 'https://www.peppercarrot.com/pt/webcomic/ep05_Special-holiday-episode.html',
    });
  });

  it('returns empty when there is nothing', () => {
    expect(parsePepperEpisodeList('<p>nada</p>', 'en')).toEqual([]);
  });
});

describe('parsePepperEpisodePage', () => {
  const episode = parsePepperEpisodeList(LIST_HTML, 'pt')[1]!;
  const PAGE_HTML = `
    <title>Episódio 5: Especial de Natal &amp; Feriado - Pepper&Carrot</title>
    <img src="https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P01.jpg">
    <img src="https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/hi-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P01.jpg">
    <img src="https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P00.jpg">
    <img src="https://www.peppercarrot.com/0_sources/ep06_Other/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E06P01.jpg">
    <img src="https://www.peppercarrot.com/cache/46a1817a29_thumb_120x120px_86q.jpg">
  `;

  it('parses title without suffix and prefers hi-res in reading order', () => {
    const page = parsePepperEpisodePage(PAGE_HTML, episode);
    expect(page.title).toBe('Episódio 5: Especial de Natal & Feriado');
    expect(page.images).toEqual([
      'https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/low-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P00.jpg',
      'https://www.peppercarrot.com/0_sources/ep05_Special-holiday-episode/hi-res/pt_Pepper-and-Carrot_by-David-Revoy_E05P01.jpg',
    ]);
  });

  it('falls back to a generated title when the tag is missing', () => {
    const page = parsePepperEpisodePage('<html></html>', episode);
    expect(page.title).toBe('Episódio 5');
    expect(page.images).toEqual([]);
  });
});

describe('decodeHtmlEntities / lowResVariantUrl', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeHtmlEntities('Tom &amp; Jerry &#8212; &#x2019;ok&quot;')).toBe(
      'Tom & Jerry — ’ok"',
    );
  });

  it('rewrites hi-res to low-res and leaves other URLs untouched', () => {
    expect(lowResVariantUrl('https://x/hi-res/a.jpg')).toBe(
      'https://x/low-res/a.jpg',
    );
    expect(lowResVariantUrl('https://x/low-res/a.jpg')).toBe(
      'https://x/low-res/a.jpg',
    );
  });
});

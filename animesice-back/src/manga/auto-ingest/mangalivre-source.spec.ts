import {
  MANGALIVRE_SITEMAP_URL,
  MANGALIVRE_SOURCES,
  mangalivreCatalogSlug,
  parseMangalivreChapterList,
  parseMangalivreChapterPages,
  parseMangalivreWorkMetadata,
  parseMangalivreWorkSitemap,
  type MangalivreChapterRef,
} from './mangalivre-source';

const BASE_URL = 'https://mangalivre.to/manga/one-piece-ptbr/';

describe('parseMangalivreChapterList', () => {
  it('extracts double-quoted chapters in descending order sorted ascending', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-3/">Capitulo 3</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-2/">Capitulo 2</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([1, 2, 3]);
    expect(chapters[0]).toEqual({
      number: 1,
      title: 'Capitulo 1',
      url: 'https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/',
      language: 'pt-BR',
    });
  });

  it('accepts single quotes and root-relative hrefs', () => {
    const html = `
      <div class='chapter-box' data-x='1'>
        <a title='Ler' href='/manga/one-piece-ptbr/capitulo-2/'>Capitulo 2</a>
      </div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters).toEqual([
      {
        number: 2,
        title: 'Capitulo 2',
        url: 'https://mangalivre.to/manga/one-piece-ptbr/capitulo-2/',
        language: 'pt-BR',
      },
    ]);
  });

  it('parses decimal chapters with dash and underscore', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-70-5/">Capitulo 70.5</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-12_5/">Capitulo 12.5</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([12.5, 70.5]);
  });

  it('keeps the first entry when a number is duplicated', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-956/">Primeiro 956</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-956/">Duplicado 956</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters).toHaveLength(1);
    expect(chapters[0]!.title).toBe('Primeiro 956');
  });

  it('excludes chapters of another work inside chapter-box', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/naruto/capitulo-1/">Naruto 1</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([1]);
    expect(chapters[0]!.url).toBe(
      'https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/',
    );
  });

  it('excludes anchors outside chapter-box', () => {
    const html = `
      <a class="btn-read" href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-99/">Ler agora</a>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>
      <a class="btn-read" href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-100/">Ler agora</a>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([1]);
  });

  it('ignores a chapter-box mention in CSS before the real boxes', () => {
    const html = `
      <style>.chapter-box{color:red}</style>
      <a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1174/">Fora 1174</a>
      <div class="chapter-box"><div class="chapter-date">hoje</div><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-2/">Capitulo 2</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([1, 2]);
  });

  it('does not let an empty chapter-box capture the following outside anchor', () => {
    const html = `
      <div class="chapter-box"></div>
      <a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-99/">Fora 99</a>
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>
    `;
    const chapters = parseMangalivreChapterList(html, BASE_URL);
    expect(chapters.map((c) => c.number)).toEqual([1]);
  });

  it('removes a single trailing dot after a digit from the title', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-3/">Capitulo 3.</a></div>
    `;
    expect(parseMangalivreChapterList(html, BASE_URL)[0]!.title).toBe(
      'Capitulo 3',
    );
  });

  it('falls back to a generated title when the anchor text is empty', () => {
    const html = `
      <div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-4/">  </a></div>
    `;
    expect(parseMangalivreChapterList(html, BASE_URL)[0]!.title).toBe(
      'Capítulo 4',
    );
  });

  it('returns empty for empty html, no match and base without manga slug', () => {
    expect(parseMangalivreChapterList('', BASE_URL)).toEqual([]);
    expect(parseMangalivreChapterList('<p>nada</p>', BASE_URL)).toEqual([]);
    expect(
      parseMangalivreChapterList(
        '<div class="chapter-box"><a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a></div>',
        'https://mangalivre.to/outra-coisa/',
      ),
    ).toEqual([]);
  });

  it('propagates a custom language', () => {
    const html = `
      <div class="chapter-box"><a href="/manga/one-piece-ptbr/capitulo-1/">Chapter 1</a></div>
    `;
    expect(parseMangalivreChapterList(html, BASE_URL, 'en')[0]!.language).toBe(
      'en',
    );
  });
});

describe('parseMangalivreChapterPages', () => {
  const chapterRef: MangalivreChapterRef = {
    number: 1,
    title: 'Capitulo 1',
    url: 'https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/',
    language: 'pt-BR',
  };
  const img = (file: string) =>
    `https://mangalivre.to/wp-content/uploads/WP-manga/data/manga_one-piece-ptbr/abc123/${file}`;

  it('keeps document order and trims a leading space in src', () => {
    const html = `
      <div class="reading-content">
        <div class="page-break"><img class="wp-manga-chapter-img" src=" ${img('002.webp')}"></div>
        <div class="page-break"><img class="foo wp-manga-chapter-img bar" src="${img('001.webp')}"></div>
      </div>
    `;
    expect(parseMangalivreChapterPages(html, chapterRef)).toEqual([
      img('002.webp'),
      img('001.webp'),
    ]);
  });

  it('excludes logo, cover thumb, tracking and other-host images', () => {
    const html = `
      <img class="img-responsive" src="${img('logo.webp')}">
      <img class="wp-manga-chapter-img" src="https://mangalivre.to/wp-content/uploads/2024/cover.webp">
      <img class="wp-manga-chapter-img" src="https://mangalivre.to/wp-content/uploads/WP-manga/data/tracking/pixel.png">
      <img class="wp-manga-chapter-img" src="https://cdn.outro.to/wp-content/uploads/WP-manga/data/manga_one-piece-ptbr/abc123/001.webp">
      <img class="wp-manga-chapter-img" src="${img('001.webp')}">
    `;
    expect(parseMangalivreChapterPages(html, chapterRef)).toEqual([
      img('001.webp'),
    ]);
  });

  it('dedups repeated pages keeping the first occurrence', () => {
    const html = `
      <img class="wp-manga-chapter-img" src="${img('001.webp')}">
      <img class="wp-manga-chapter-img" src="${img('001.webp')}">
      <img class="wp-manga-chapter-img" src="${img('002.jpg')}">
    `;
    expect(parseMangalivreChapterPages(html, chapterRef)).toEqual([
      img('001.webp'),
      img('002.jpg'),
    ]);
  });

  it('excludes non-token class matches and data-src-only images', () => {
    const html = `
      <img class="xwp-manga-chapter-img" src="${img('001.webp')}" data-src="${img('001.webp')}">
      <img class="wp-manga-chapter-img" data-src="${img('002.webp')}">
      <img class="wp-manga-chapter-img" src="${img('003.webp')}">
    `;
    expect(parseMangalivreChapterPages(html, chapterRef)).toEqual([
      img('003.webp'),
    ]);
  });

  it('returns empty when there is no page image', () => {
    expect(parseMangalivreChapterPages('', chapterRef)).toEqual([]);
    expect(
      parseMangalivreChapterPages('<p>sem imagens</p>', chapterRef),
    ).toEqual([]);
  });
});

describe('parseMangalivreWorkMetadata', () => {
  const completeHtml = `
    <h1>One Piece</h1>
    <div class="description-summary"><div class="summary__content"><p>Tripulação do <strong>Chapéu de Palha</strong> busca o tesouro.</p></div></div>
    <div class="c-blog__heading"><h4>Detalhes</h4></div>
    <h5>Autor(es)</h5><div class="author-content">Eiichiro Oda , Equipe</div>
    <div class="genres-content"><a href="/genre/action">Action</a><a href="/genre/adventure">Aventura</a></div>
    <h5>Status</h5><div class="summary-content">Em Andamento</div>
  `;

  it('extracts the full work metadata', () => {
    expect(
      parseMangalivreWorkMetadata(completeHtml, 'one-piece', 'pt-BR'),
    ).toEqual({
      slug: 'one-piece',
      title: 'One Piece',
      synopsis: 'Tripulação do Chapéu de Palha busca o tesouro.',
      author: 'Eiichiro Oda, Equipe',
      genres: ['Action', 'Aventura'],
      languages: ['pt-BR'],
      status: 'ONGOING',
    });
  });

  it('maps Completo to COMPLETED', () => {
    const html = `
      <h1>One Piece</h1>
      <h5>Status</h5><div class="summary-content">Completo</div>
    `;
    const metadata = parseMangalivreWorkMetadata(html, 'one-piece', 'pt-BR');
    expect(metadata.status).toBe('COMPLETED');
  });

  it('omits author and genres when absent', () => {
    const metadata = parseMangalivreWorkMetadata(
      '<h1>One Piece</h1><p>sem blocos</p>',
      'one-piece',
      'pt-BR',
    );
    expect(metadata.author).toBeUndefined();
    expect(metadata.genres).toBeUndefined();
    expect(metadata).not.toHaveProperty('author');
    expect(metadata).not.toHaveProperty('genres');
  });

  it('falls back to the title when description-summary never closes', () => {
    const html = `
      <h1>One Piece</h1>
      <div class="description-summary"><p>Sinopse sem fechamento.
    `;
    const metadata = parseMangalivreWorkMetadata(html, 'one-piece', 'pt-BR');
    expect(metadata.synopsis).toBe('One Piece');
  });

  it('omits genres when genres-content never closes', () => {
    const html = `
      <h1>One Piece</h1>
      <div class="genres-content"><a href="/genre/action">Action</a><a href="/genre/adventure">Aventura</a>
      <a href="https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/">Capitulo 1</a>
    `;
    const metadata = parseMangalivreWorkMetadata(html, 'one-piece', 'pt-BR');
    expect(metadata.genres).toBeUndefined();
    expect(metadata).not.toHaveProperty('genres');
  });

  it('falls back to the slug as title when there is no h1', () => {
    const metadata = parseMangalivreWorkMetadata(
      '<p>sem título</p>',
      'one-piece',
      'pt-BR',
    );
    expect(metadata.title).toBe('one-piece');
    expect(metadata.synopsis).toBe('one-piece');
  });
});

describe('MANGALIVRE_SOURCES', () => {
  it('has unique valid slugs and work urls under mangalivre.to/manga/', () => {
    const slugs = MANGALIVRE_SOURCES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const source of MANGALIVRE_SOURCES) {
      expect(source.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(source.workUrl.startsWith('https://mangalivre.to/manga/')).toBe(
        true,
      );
    }
  });

  it('starts with the approved one-piece entry', () => {
    expect(MANGALIVRE_SOURCES[0]).toEqual({
      slug: 'one-piece',
      workUrl: 'https://mangalivre.to/manga/one-piece-ptbr/',
      language: 'pt-BR',
    });
  });
});

describe('parseMangalivreWorkSitemap', () => {
  it('exposes the wp-manga sitemap url', () => {
    expect(MANGALIVRE_SITEMAP_URL).toBe(
      'https://mangalivre.to/wp-manga-sitemap.xml',
    );
  });

  it('extracts exact work locs preserving order and deduping', () => {
    const xml = `
      <urlset>
        <url><loc>https://mangalivre.to/manga/one-piece-ptbr/</loc></url>
        <url><loc>https://mangalivre.to/manga/naruto/</loc></url>
        <url><loc>https://mangalivre.to/manga/one-piece-ptbr/</loc></url>
        <url><loc>https://mangalivre.to/manga/chainsaw-man-pt-br/</loc></url>
      </urlset>
    `;
    expect(parseMangalivreWorkSitemap(xml)).toEqual([
      'https://mangalivre.to/manga/one-piece-ptbr/',
      'https://mangalivre.to/manga/naruto/',
      'https://mangalivre.to/manga/chainsaw-man-pt-br/',
    ]);
  });

  it('ignores chapter locs, other paths, other hosts and invalid slugs', () => {
    const xml = `
      <urlset>
        <url><loc>https://mangalivre.to/manga/one-piece-ptbr/capitulo-1/</loc></url>
        <url><loc>https://mangalivre.to/outra-coisa/</loc></url>
        <url><loc>https://example.com/manga/foo/</loc></url>
        <url><loc>https://mangalivre.to/manga/UPPER/</loc></url>
        <url><loc>https://mangalivre.to/manga/with_underscore/</loc></url>
        <url><loc>https://mangalivre.to/manga/valid-work/</loc></url>
      </urlset>
      <a href="https://mangalivre.to/manga/html-work/">html</a>
    `;
    expect(parseMangalivreWorkSitemap(xml)).toEqual([
      'https://mangalivre.to/manga/valid-work/',
    ]);
  });

  it('returns empty for empty xml, empty urlset and html', () => {
    expect(parseMangalivreWorkSitemap('')).toEqual([]);
    expect(parseMangalivreWorkSitemap('<urlset></urlset>')).toEqual([]);
    expect(
      parseMangalivreWorkSitemap(
        '<html><body><a href="https://mangalivre.to/manga/foo/">x</a></body></html>',
      ),
    ).toEqual([]);
  });
});

describe('mangalivreCatalogSlug', () => {
  it('removes only a final -ptbr or -pt-br suffix', () => {
    expect(mangalivreCatalogSlug('one-piece-ptbr')).toBe('one-piece');
    expect(mangalivreCatalogSlug('chainsaw-man-pt-br')).toBe('chainsaw-man');
    expect(mangalivreCatalogSlug('nano-machine')).toBe('nano-machine');
  });

  it('leaves a suffix in the middle untouched', () => {
    expect(mangalivreCatalogSlug('ptbr-adventures')).toBe('ptbr-adventures');
    expect(mangalivreCatalogSlug('one-piece-ptbr-extra')).toBe(
      'one-piece-ptbr-extra',
    );
    expect(mangalivreCatalogSlug('my-pt-br-story')).toBe('my-pt-br-story');
  });
});

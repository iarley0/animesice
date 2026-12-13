import {
  FliptruAdapter,
  classifyFliptruAccess,
  parseChapterListHtml,
  parseChapterPagesHtml,
  parseNextChapterListPage,
} from './fliptru';

// Fixtures nos dois padrões medidos no Cycle 1 (ch001 pag7/capa.webp e
// ch018 slug+timestamp). HTML sintético mínimo, sem rede.
const LISTING_PAGE_1 = `
<html><body>
<header><a href="/payments/coins/checkout">Adquirir moedas</a></header>
<h1>Sense Life</h1>
<div class="chapter-list-item">
  <a href="/comic/sense-life/001?origin=chapter-list&extra=page_">001 - Um acordo até a morte</a>
  <span class="badge">A16</span>
</div>
<div class="chapter-list-item">
  <a href="/comic/sense-life/002?origin=chapter-list&extra=page_">002 - Segundo ato</a>
</div>
<a href="/comic/sense-life/chapters?order=asc&page=2">Carregar mais capítulos</a>
</body></html>`;

const LISTING_PAGE_2 = `
<html><body>
<div class="chapter-list-item">
  <a href='/comic/sense-life/003?origin=chapter-list&extra=page_'>003 - Terceiro ato</a>
</div>
<div class="chapter-list-item">
  <a href='/comic/sense-life/004?origin=chapter-list&extra=page_'>004 - Quarto ato</a>
  <i class="fa-solid fa-lock"></i><span>Capítulo bloqueado</span>
</div>
</body></html>`;

const CHAPTER_CH001_STYLE = `
<html><head><title>001</title></head><body>
<header><a href="/payments/coins/checkout">Adquirir moedas</a> <a href="/users/login/">Entrar</a></header>
<img src="https://facebook.com/tr?id=123" width="1" height="1" style="display:none">
<img src="/static/logo.png" alt="logo">
<main>
<img
  src="https://media.fliptru.com.br/comic/sense-life/001/capa.webp"
  alt="Página 1 de Um acordo até a morte"
  loading="lazy">
<img
  src="https://media.fliptru.com.br/comic/sense-life/001/pag00.png"
  alt="Página 2 de Um acordo até a morte">
<img src="https://media.fliptru.com.br/comic/sense-life/001/pag7.webp" alt="Página 3 de Um acordo até a morte">
</main>
</body></html>`;

const CHAPTER_CH018_STYLE = `
<html><body>
<main>
<img src='https://media.fliptru.com.br/comic/sense-life/018/capa_1715000000.png' alt='Página 1'>
<img src='https://media.fliptru.com.br/comic/sense-life/018/contracapa_1715000001.png' alt='Página 2'>
<img src='https://media.fliptru.com.br/comic/sense-life/018/pg01_1715000002.png' alt='Página 3'>
</main>
</body></html>`;

const CHAPTER_BLOCKED = `
<html><body>
<header><a href="/payments/coins/checkout">Adquirir moedas</a></header>
<main><i class="fa-lock"></i> Capítulo bloqueado. Desbloquear com moedas.</main>
</body></html>`;

describe('fliptru parser (Cycle 1 selectors)', () => {
  const base = 'https://fliptru.com.br/comic/sense-life';

  it('lista capítulos da paginação em ordem, com número/título/URL', () => {
    const refs = parseChapterListHtml(LISTING_PAGE_1, base);
    expect(refs.map((ref) => ref.number)).toEqual([1, 2]);
    expect(refs[0]?.title).toBe('Um acordo até a morte');
    expect(refs[0]?.url).toContain('/comic/sense-life/001');
    expect(refs[0]?.language).toBe('pt-BR');
  });

  it('aceita href com aspas simples (página 2) e marca cadeado no item', () => {
    const refs = parseChapterListHtml(LISTING_PAGE_2, base);
    expect(refs.map((ref) => ref.number)).toEqual([3, 4]);
    expect(refs[0]?.access).toBe('UNKNOWN');
    expect(refs[1]?.access).toBe('BLOCKED');
  });

  it('encontra a próxima página da listagem', () => {
    expect(parseNextChapterListPage(LISTING_PAGE_1, base)).toContain('page=2');
    expect(parseNextChapterListPage(LISTING_PAGE_2, base)).toBeNull();
  });

  it('extrai páginas ch001 em ordem de documento, excluindo tracking/logo', () => {
    const pages = parseChapterPagesHtml(CHAPTER_CH001_STYLE);
    expect(pages.map((page) => page.url.split('/').pop())).toEqual([
      'capa.webp',
      'pag00.png',
      'pag7.webp',
    ]);
    expect(pages[0]?.alt).toContain('Página 1');
    expect(pages[2]?.alt).toContain('Página 3');
  });

  it('extrai páginas ch018 (slug+timestamp, aspas simples) em ordem', () => {
    const pages = parseChapterPagesHtml(CHAPTER_CH018_STYLE);
    expect(pages.map((page) => page.url.split('/').pop())).toEqual([
      'capa_1715000000.png',
      'contracapa_1715000001.png',
      'pg01_1715000002.png',
    ]);
  });
});

describe('classifyFliptruAccess', () => {
  it('FREE: imagens presentes e só marcadores globais (sem falso-positivo)', () => {
    expect(
      classifyFliptruAccess({
        chapterHtml: CHAPTER_CH001_STYLE,
        pageImageCount: 3,
      }),
    ).toBe('FREE');
  });

  it('BLOCKED: cadeado dentro do chapter-list-item', () => {
    const item = `<div class="chapter-list-item"><i class="fa-lock"></i> bloqueado</div>`;
    expect(
      classifyFliptruAccess({ listingItemHtml: item, pageImageCount: 0 }),
    ).toBe('BLOCKED');
  });

  it('BLOCKED: capítulo com marcador de bloqueio mesmo com imagens', () => {
    expect(
      classifyFliptruAccess({
        chapterHtml: CHAPTER_BLOCKED,
        pageImageCount: 2,
      }),
    ).toBe('BLOCKED');
  });

  it('BLOCKED: documento de capítulo aberto sem nenhuma imagem', () => {
    expect(
      classifyFliptruAccess({
        chapterHtml: CHAPTER_BLOCKED,
        pageImageCount: 0,
      }),
    ).toBe('BLOCKED');
  });

  it('UNKNOWN: sem documento de capítulo (listagem limpa ou nada)', () => {
    expect(
      classifyFliptruAccess({
        listingItemHtml:
          '<div class="chapter-list-item"><a href="/x">001 - A</a></div>',
        pageImageCount: 0,
      }),
    ).toBe('UNKNOWN');
    expect(classifyFliptruAccess({ pageImageCount: 0 })).toBe('UNKNOWN');
  });
});

describe('FliptruAdapter com fetcher injetado (sem rede)', () => {
  const workUrl = 'https://fliptru.com.br/comic/sense-life';
  const pages: Record<string, string> = {
    [workUrl]: LISTING_PAGE_1,
    [`${workUrl}/chapters?order=asc&page=2`]: LISTING_PAGE_2,
    [`${workUrl}/001?origin=chapter-list&extra=page_`]: CHAPTER_CH001_STYLE,
    [`${workUrl}/004?origin=chapter-list&extra=page_`]: CHAPTER_BLOCKED,
  };
  const calls: string[] = [];
  const adapter = new FliptruAdapter({
    fetchText: async (url: string) => {
      calls.push(url);
      const html = pages[url];
      if (!html) throw new Error(`fixture ausente: ${url}`);
      return html;
    },
  });

  beforeEach(() => {
    calls.length = 0;
  });

  it('discoverWork extrai o título do <h1>', async () => {
    await expect(adapter.discoverWork(workUrl)).resolves.toEqual({
      sourceWorkUrl: workUrl,
      title: 'Sense Life',
    });
  });

  it('listChapters segue a paginação, deduplica e ordena por número', async () => {
    const work = await adapter.discoverWork(workUrl);
    const chapters = await adapter.listChapters(work);
    expect(chapters.map((chapter) => chapter.number)).toEqual([1, 2, 3, 4]);
    expect(calls.filter((url) => url.includes('page=2'))).toHaveLength(1);
  });

  it('getChapterPages devolve FREE com páginas ordenadas', async () => {
    const chapter = {
      number: 1,
      title: 'Um acordo até a morte',
      language: 'pt-BR',
      url: `${workUrl}/001?origin=chapter-list&extra=page_`,
      access: 'UNKNOWN' as const,
    };
    const result = await adapter.getChapterPages(chapter);
    expect(result.access).toBe('FREE');
    expect(result.chapter.access).toBe('FREE');
    expect(result.pages).toHaveLength(3);
  });

  it('getChapterPages devolve BLOCKED sem páginas para capítulo bloqueado', async () => {
    const chapter = {
      number: 4,
      title: 'Quarto ato',
      language: 'pt-BR',
      url: `${workUrl}/004?origin=chapter-list&extra=page_`,
      access: 'UNKNOWN' as const,
    };
    const result = await adapter.getChapterPages(chapter);
    expect(result.access).toBe('BLOCKED');
    expect(result.pages).toEqual([]);
  });

  it('classifyAccess delega ao classificador escopado', () => {
    expect(
      adapter.classifyAccess({
        chapterHtml: CHAPTER_CH001_STYLE,
        pageImageCount: 3,
      }),
    ).toBe('FREE');
  });
});

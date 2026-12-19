import { commonsFileUrl, STATIC_WORKS } from './static-source';

describe('commonsFileUrl', () => {
  it('builds a width-limited Special:FilePath URL', () => {
    expect(commonsFileUrl('Nhô Quim.jpg')).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Nh%C3%B4%20Quim.jpg?width=1600',
    );
    expect(commonsFileUrl('A B.jpg', 800)).toContain('?width=800');
  });

  it('rewrites only when needed (low-res fallback keeps URL shape)', () => {
    expect(commonsFileUrl('X.jpg')).not.toContain('/hi-res/');
  });
});

describe('STATIC_WORKS', () => {
  it('has unique slugs and metadata matching each slug', () => {
    const slugs = STATIC_WORKS.map((w) => w.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const work of STATIC_WORKS) {
      expect(work.metadata.slug).toBe(work.slug);
      const chapterKeys = work.chapters.map(
        (c) => `${c.number}:${c.language ?? 'en'}`,
      );
      expect(new Set(chapterKeys).size).toBe(chapterKeys.length);
      for (const chapter of work.chapters) {
        expect(chapter.files.length).toBeGreaterThan(0);
      }
    }
  });

  it('expands the Hokusai volume into 35 sequential files', () => {
    const hokusai = STATIC_WORKS.find((w) => w.slug === 'hokusai-manga')!;
    expect(hokusai.chapters).toHaveLength(1);
    const files = hokusai.chapters[0]!.files;
    expect(files).toHaveLength(35);
    expect(files[0]).toContain('(01 of 35).jpg');
    expect(files[34]).toContain('(35 of 35).jpg');
  });
});

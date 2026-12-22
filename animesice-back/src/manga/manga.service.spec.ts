import { BadRequestException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { MangaStatus } from '@prisma/client';
import { MangaService } from './manga.service';
import { validateImage } from './manga-image';
import { MangaImageStore } from './manga-image-store.service';

jest.mock('./manga-image', () => ({ validateImage: jest.fn() }));

describe('MangaService', () => {
  let service: MangaService;
  let prisma: any;
  let store: any;

  const baseMangaMeta = {
    slug: 'sample-manga',
    title: 'Sample Manga',
    synopsis: 'Synopsis text',
    status: MangaStatus.ONGOING,
  };

  const baseChapterMeta = {
    number: 1,
    title: 'Updated title',
    language: 'en',
  };

  beforeEach(() => {
    prisma = {
      manga: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      mangaChapter: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
      mangaPage: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        findFirst: jest.fn(),
      },
      mangaEntry: { findMany: jest.fn() },
      notification: { createMany: jest.fn() },
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };
    store = {
      isEnabled: jest.fn().mockReturnValue(false),
      objectKeyForHash: jest.fn((hash: string) => `manga-pages/${hash}.webp`),
      put: jest.fn().mockResolvedValue(undefined),
      get: jest.fn(),
    };
    service = new MangaService(prisma, store as MangaImageStore);
    (validateImage as jest.Mock).mockResolvedValue({ width: 10, height: 20 });
  });

  it('updates chapter metadata on identical-page reimport without rewriting page bytes or notifying', async () => {
    const tx = prisma;
    tx.manga.findUnique.mockResolvedValue({
      id: 'm1',
      slug: 'sample',
      enabled: true,
    });
    tx.mangaChapter.findUnique.mockResolvedValue({ pages: [{ hash: 'same' }] });
    tx.mangaChapter.upsert.mockResolvedValue({ id: 'sample:1:en' });
    tx.mangaChapter.findUniqueOrThrow.mockResolvedValue({ id: 'sample:1:en' });
    tx.mangaPage.findFirst.mockResolvedValue({ id: 'p1' });
    tx.mangaChapter.findMany.mockResolvedValue([{ language: 'en' }]);
    tx.manga.update.mockResolvedValue({});
    tx.$transaction.mockImplementation(
      (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'm1', enabled: true }]);
    const hash = createHash('sha256').update(Buffer.from('page')).digest('hex');
    tx.mangaChapter.findUnique.mockResolvedValueOnce({ pages: [{ hash }] });

    await service.importChapter(
      'sample',
      {
        number: 1,
        title: 'Updated title',
        language: 'en',
      },
      [{ buffer: Buffer.from('page'), mime: 'image/png' }],
    );

    expect(tx.mangaChapter.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          title: 'Updated title',
          language: 'en',
        }),
      }),
    );
    expect(tx.mangaPage.deleteMany).not.toHaveBeenCalled();
    expect(tx.mangaPage.createMany).not.toHaveBeenCalled();
    expect(tx.notification.createMany).not.toHaveBeenCalled();
    expect(tx.manga.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          coverUrl: '/api/mangas/sample/pages/p1',
        }),
      }),
    );
  });

  it('uploads changed pages to object storage and persists key/size instead of bytes', async () => {
    store.isEnabled.mockReturnValue(true);
    const tx = prisma;
    tx.manga.findUnique.mockResolvedValue({
      id: 'm1',
      slug: 'sample',
      enabled: true,
    });
    tx.mangaChapter.findUnique.mockResolvedValue({
      pages: [{ hash: 'old-hash' }],
    });
    tx.mangaChapter.upsert.mockResolvedValue({ id: 'sample:1:en' });
    tx.mangaChapter.findUniqueOrThrow.mockResolvedValue({ id: 'sample:1:en' });
    tx.mangaPage.findFirst.mockResolvedValue({ id: 'p1' });
    tx.mangaChapter.findMany.mockResolvedValue([{ language: 'en' }]);
    tx.manga.update.mockResolvedValue({});
    tx.$transaction.mockImplementation(
      (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'm1', enabled: true }]);

    const buffer = Buffer.from('page');
    const hash = createHash('sha256').update(buffer).digest('hex');
    await service.importChapter(
      'sample',
      { number: 1, title: 'Updated title', language: 'en' },
      [{ buffer, mime: 'image/png' }],
    );

    const key = `manga-pages/${hash}.webp`;
    expect(store.objectKeyForHash).toHaveBeenCalledWith(hash);
    expect(store.put).toHaveBeenCalledWith(key, buffer, 'image/png');
    expect(tx.mangaPage.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          chapterId: 'sample:1:en',
          order: 1,
          storageKey: key,
          size: buffer.length,
          hash,
          bytes: null,
        }),
      ],
    });
  });

  it('curates catalog totals and facets to enabled manga with enabled chapters', async () => {
    prisma.manga.count.mockResolvedValue(1);
    prisma.$queryRaw
      .mockResolvedValueOnce([{ genre: 'Drama' }, { genre: '' }])
      .mockResolvedValueOnce([{ language: 'en' }, { language: '' }]);
    prisma.manga.findMany.mockResolvedValueOnce([{ id: 'with-chapter' }]);

    const result = await service.catalog({ page: 1 });

    expect(prisma.manga.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          chapters: { some: { enabled: true } },
        }),
      }),
    );
    expect(prisma.manga.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          chapters: { some: { enabled: true } },
        }),
      }),
    );
    expect(result.genres).toEqual(['Drama']);
    expect(result.languages).toEqual(['en']);
  });

  describe('createManga', () => {
    it('creates manga with trimmed fields and normalized optional arrays', async () => {
      prisma.manga.create.mockResolvedValue({ id: 'm1' });

      await service.createManga({
        slug: '  sample-manga  ',
        title: '  Sample Manga  ',
        alternativeTitles: ['Alt 1'],
        synopsis: 'A story',
        author: '  Author  ',
        artist: '  Artist  ',
        genres: [' Action ', '   ', 'Drama'],
        languages: [' pt-BR ', '', 'en'],
        status: MangaStatus.COMPLETED,
      });

      expect(prisma.manga.create).toHaveBeenCalledWith({
        data: {
          slug: 'sample-manga',
          title: 'Sample Manga',
          alternativeTitles: ['Alt 1'],
          synopsis: 'A story',
          author: 'Author',
          artist: 'Artist',
          genres: ['Action', 'Drama'],
          languages: ['pt-BR', 'en'],
          status: MangaStatus.COMPLETED,
        },
      });
    });

    it('defaults omitted optional fields and maps whitespace author/artist to null', async () => {
      prisma.manga.create.mockResolvedValue({ id: 'm2' });

      await service.createManga({
        ...baseMangaMeta,
        synopsis: undefined as any,
        author: '   ',
        artist: '',
      });

      expect(prisma.manga.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          alternativeTitles: [],
          synopsis: '',
          author: null,
          artist: null,
          genres: [],
          languages: [],
        }),
      });
    });

    it('rejects empty slug or title', async () => {
      await expect(
        service.createManga({ ...baseMangaMeta, slug: '   ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createManga({ ...baseMangaMeta, title: '   ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('refreshManga', () => {
    it('returns early when manga is not found', async () => {
      prisma.manga.findUnique.mockResolvedValue(null);

      await service.refreshManga(prisma, 'missing-id');

      expect(prisma.mangaChapter.findMany).not.toHaveBeenCalled();
      expect(prisma.mangaPage.findFirst).not.toHaveBeenCalled();
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      expect(prisma.manga.update).not.toHaveBeenCalled();
    });

    it('sets coverUrl to null and deduplicates/sorts languages when no enabled pages exist', async () => {
      prisma.manga.findUnique.mockResolvedValue({ slug: 'sample' });
      prisma.mangaChapter.findMany.mockResolvedValue([
        { language: ' pt-BR ' },
        { language: 'en' },
        { language: 'pt-BR' },
        { language: '   ' },
      ]);
      prisma.mangaPage.findFirst.mockResolvedValue(null);
      prisma.manga.update.mockResolvedValue({});

      await service.refreshManga(prisma, 'm1');

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.manga.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({
          languages: ['en', 'pt-BR'],
          coverUrl: null,
          updatedAt: expect.any(Date),
        }),
      });
    });
  });

  describe('importChapter', () => {
    it('rejects empty title, invalid chapter number/language, and empty pages', async () => {
      await expect(
        service.importChapter('sample', { ...baseChapterMeta, title: '  ' }, [
          { buffer: Buffer.from('a'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.importChapter('sample', { ...baseChapterMeta, number: -1 }, [
          { buffer: Buffer.from('a'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.importChapter('sample', { ...baseChapterMeta, number: NaN }, [
          { buffer: Buffer.from('a'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.importChapter(
          'sample',
          { ...baseChapterMeta, language: '   ' },
          [{ buffer: Buffer.from('a'), mime: 'image/png' }],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.importChapter('sample', baseChapterMeta, []),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects page count, single page byte size, and total chapter byte size limits', async () => {
      const tooManyPages = Array.from({ length: 101 }, () => ({
        buffer: Buffer.from('x'),
        mime: 'image/png',
      }));
      await expect(
        service.importChapter('sample', baseChapterMeta, tooManyPages),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.importChapter('sample', baseChapterMeta, [
          { buffer: Buffer.alloc(4 * 1024 * 1024 + 1), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      const maxPage = Buffer.alloc(4 * 1024 * 1024);
      const overChapterLimit = Array.from({ length: 11 }, () => ({
        buffer: maxPage,
        mime: 'image/png',
      }));
      await expect(
        service.importChapter('sample', baseChapterMeta, overChapterLimit),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('propagates validateImage failure before opening a transaction', async () => {
      (validateImage as jest.Mock).mockRejectedValueOnce(
        new BadRequestException('Invalid image'),
      );

      await expect(
        service.importChapter('sample', baseChapterMeta, [
          { buffer: Buffer.from('bad'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when manga does not exist or is disabled', async () => {
      prisma.$transaction.mockImplementation(
        (callback: (client: typeof prisma) => unknown) => callback(prisma),
      );

      prisma.$queryRaw.mockResolvedValueOnce([]);
      await expect(
        service.importChapter('sample', baseChapterMeta, [
          { buffer: Buffer.from('p'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(NotFoundException);

      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'm1', enabled: false }]);
      await expect(
        service.importChapter('sample', baseChapterMeta, [
          { buffer: Buffer.from('p'), mime: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('imports a new chapter, excludes opted-out users via query filter, and batches notifications in chunks of 500', async () => {
      prisma.$transaction.mockImplementation(
        (callback: (client: typeof prisma) => unknown) => callback(prisma),
      );
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 'm1', enabled: true, title: 'Sample Manga' },
      ]);
      prisma.mangaChapter.findUnique.mockResolvedValueOnce(null);
      prisma.mangaChapter.upsert.mockResolvedValue({ id: 'sample:1.5:pt-br' });
      const followers = Array.from({ length: 501 }, (_, i) => ({
        userId: `u-${i}`,
      }));
      prisma.mangaEntry.findMany.mockResolvedValueOnce(followers);
      prisma.manga.findUnique.mockResolvedValueOnce({ slug: 'sample' });
      prisma.mangaChapter.findMany.mockResolvedValueOnce([
        { language: 'pt-br' },
      ]);
      prisma.mangaPage.findFirst.mockResolvedValueOnce({ id: 'p1' });
      prisma.mangaChapter.findUniqueOrThrow.mockResolvedValueOnce({
        id: 'sample:1.5:pt-br',
      });

      const pageBuf1 = Buffer.from('page-1');
      const pageBuf2 = Buffer.from('page-2');
      const result = await service.importChapter(
        'sample',
        { ...baseChapterMeta, number: 1.5, language: ' PT-BR ' },
        [
          { buffer: pageBuf1, mime: 'image/png' },
          { buffer: pageBuf2, mime: 'image/jpeg' },
        ],
      );

      expect(result).toEqual({ id: 'sample:1.5:pt-br' });
      expect(prisma.mangaChapter.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sample:1.5:pt-br' },
          create: expect.objectContaining({
            id: 'sample:1.5:pt-br',
            mangaId: 'm1',
            language: 'pt-br',
          }),
        }),
      );
      expect(prisma.mangaPage.deleteMany).toHaveBeenCalledWith({
        where: { chapterId: 'sample:1.5:pt-br' },
      });
      expect(prisma.mangaPage.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            chapterId: 'sample:1.5:pt-br',
            order: 1,
            mime: 'image/png',
            width: 10,
            height: 20,
            hash: createHash('sha256').update(pageBuf1).digest('hex'),
          }),
          expect.objectContaining({
            chapterId: 'sample:1.5:pt-br',
            order: 2,
            mime: 'image/jpeg',
            width: 10,
            height: 20,
            hash: createHash('sha256').update(pageBuf2).digest('hex'),
          }),
        ],
      });
      expect(prisma.mangaEntry.findMany).toHaveBeenCalledWith({
        where: {
          mangaId: 'm1',
          following: true,
          OR: [
            {
              user: {
                notificationPreferences: {
                  none: { typeId: 'SYSTEM', channel: 'IN_APP' },
                },
              },
            },
            {
              user: {
                notificationPreferences: {
                  some: {
                    typeId: 'SYSTEM',
                    channel: 'IN_APP',
                    enabled: true,
                  },
                },
              },
            },
          ],
        },
        select: { userId: true },
      });
      expect(prisma.notification.createMany).toHaveBeenCalledTimes(2);
      expect(prisma.notification.createMany.mock.calls[0][0].data).toHaveLength(
        500,
      );
      expect(prisma.notification.createMany.mock.calls[1][0].data).toHaveLength(
        1,
      );
      expect(prisma.notification.createMany.mock.calls[1][0].data[0]).toEqual({
        userId: 'u-500',
        type: 'SYSTEM',
        title: 'Novo capítulo 1.5 de Sample Manga',
        body: 'Sample Manga — Capítulo 1.5: Updated title — PT-BR',
        linkUrl: '/mangas/sample/ler/sample:1.5:pt-br',
        targetId: 'sample:1.5:pt-br',
      });
    });

    it('imports a new chapter with zero eligible followers without calling notification.createMany', async () => {
      prisma.$transaction.mockImplementation(
        (callback: (client: typeof prisma) => unknown) => callback(prisma),
      );
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'm1', enabled: true }]);
      prisma.mangaChapter.findUnique.mockResolvedValueOnce(null);
      prisma.mangaEntry.findMany.mockResolvedValueOnce([]);
      prisma.manga.findUnique.mockResolvedValueOnce({ slug: 'sample' });
      prisma.mangaChapter.findMany.mockResolvedValueOnce([{ language: 'en' }]);
      prisma.mangaPage.findFirst.mockResolvedValueOnce({ id: 'p1' });
      prisma.mangaChapter.findUniqueOrThrow.mockResolvedValueOnce({
        id: 'sample:1:en',
      });

      await service.importChapter('sample', baseChapterMeta, [
        { buffer: Buffer.from('only-page'), mime: 'image/webp' },
      ]);

      expect(prisma.mangaPage.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
    });

    it('rewrites pages without notifying when reimporting a chapter with changed hashes or page counts', async () => {
      prisma.$transaction.mockImplementation(
        (callback: (client: typeof prisma) => unknown) => callback(prisma),
      );
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'm1', enabled: true }]);
      prisma.mangaChapter.findUnique.mockResolvedValueOnce({
        pages: [{ hash: 'different-hash' }],
      });
      prisma.manga.findUnique.mockResolvedValueOnce({ slug: 'sample' });
      prisma.mangaChapter.findMany.mockResolvedValueOnce([{ language: 'en' }]);
      prisma.mangaPage.findFirst.mockResolvedValueOnce({ id: 'p1' });
      prisma.mangaChapter.findUniqueOrThrow.mockResolvedValueOnce({
        id: 'sample:1:en',
      });

      await service.importChapter('sample', baseChapterMeta, [
        { buffer: Buffer.from('new-page'), mime: 'image/png' },
      ]);

      expect(prisma.mangaPage.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.mangaPage.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.mangaEntry.findMany).not.toHaveBeenCalled();
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
    });
  });

  describe('latestChapters', () => {
    const chapterRow = (overrides: Record<string, unknown> = {}) => ({
      id: 'sample:2:pt-br',
      number: 2,
      title: 'Chapter Two',
      language: 'pt-br',
      publishedAt: new Date('2026-12-13T12:00:00.000Z'),
      manga: {
        slug: 'sample',
        title: 'Sample Manga',
        coverUrl: '/api/mangas/sample/pages/p1',
      },
      _count: { pages: 4 },
      ...overrides,
    });

    it('queries only enabled manga/chapters with enabled pages, newest first, and maps the feed item shape', async () => {
      prisma.mangaChapter.findMany.mockResolvedValueOnce([chapterRow()]);

      const result = await service.latestChapters();

      expect(prisma.mangaChapter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            enabled: true,
            manga: { enabled: true },
            pages: { some: { enabled: true } },
          },
          orderBy: [{ publishedAt: 'desc' }],
          take: 12,
          select: expect.objectContaining({
            id: true,
            _count: { select: { pages: { where: { enabled: true } } } },
            manga: {
              select: { slug: true, title: true, coverUrl: true },
            },
          }),
        }),
      );
      expect(result).toEqual([
        {
          chapterId: 'sample:2:pt-br',
          number: 2,
          title: 'Chapter Two',
          language: 'pt-br',
          pageCount: 4,
          publishedAt: new Date('2026-12-13T12:00:00.000Z'),
          manga: {
            slug: 'sample',
            title: 'Sample Manga',
            coverUrl: '/api/mangas/sample/pages/p1',
          },
        },
      ]);
    });

    it('honours an explicit limit and preserves the database ordering of rows', async () => {
      prisma.mangaChapter.findMany.mockResolvedValueOnce([
        chapterRow({ id: 'sample:3:pt-br', number: 3 }),
        chapterRow({ id: 'sample:2:pt-br', number: 2 }),
      ]);

      const result = await service.latestChapters(2);

      expect(prisma.mangaChapter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 2 }),
      );
      expect(result.map((item) => item.chapterId)).toEqual([
        'sample:3:pt-br',
        'sample:2:pt-br',
      ]);
    });
  });

  describe('catalog', () => {
    it('applies q, genre, language, status filters, title sort, and deduplicated sorted facets', async () => {
      prisma.manga.count.mockResolvedValue(2);
      prisma.$queryRaw
        .mockResolvedValueOnce([{ genre: ' Drama ' }, { genre: '   ' }])
        .mockResolvedValueOnce([
          { language: ' pt-BR ' },
          { language: 'en' },
          { language: 'pt-BR' },
          { language: '' },
        ]);
      prisma.manga.findMany.mockResolvedValueOnce([{ id: 'm1' }, { id: 'm2' }]);

      const result = await service.catalog({
        q: '  naruto  ',
        genre: '  Action  ',
        language: '  en  ',
        status: MangaStatus.ONGOING,
        sort: 'title',
        page: '2',
      });

      expect(prisma.manga.count).toHaveBeenCalledWith({
        where: {
          enabled: true,
          chapters: {
            some: {
              enabled: true,
              language: { equals: 'en', mode: 'insensitive' },
            },
          },
          OR: [
            { title: { contains: 'naruto', mode: 'insensitive' } },
            { alternativeTitles: { has: 'naruto' } },
          ],
          genres: { has: 'Action' },
          status: MangaStatus.ONGOING,
        },
      });
      expect(prisma.manga.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 24,
          take: 24,
          orderBy: { title: 'asc' },
        }),
      );
      expect(result).toEqual({
        items: [{ id: 'm1' }, { id: 'm2' }],
        total: 2,
        page: 2,
        pageSize: 24,
        genres: ['Drama'],
        languages: ['en', 'pt-BR'],
      });
    });

    it('normalizes invalid or non-positive page numbers and defaults sort to updatedAt desc', async () => {
      for (const badPage of [0, -3, 'not-a-number', undefined]) {
        prisma.manga.count.mockResolvedValueOnce(0);
        prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
        prisma.manga.findMany.mockResolvedValueOnce([]);

        const result = await service.catalog({
          q: '   ',
          genre: '   ',
          language: '   ',
          sort: 'updated',
          page: badPage,
        });

        expect(result.page).toBe(1);
        expect(prisma.manga.findMany).toHaveBeenLastCalledWith(
          expect.objectContaining({
            skip: 0,
            take: 24,
            orderBy: { updatedAt: 'desc' },
          }),
        );
      }
    });

    it('sorts by popularity preserving raw SQL order and filtering missing records', async () => {
      prisma.manga.count.mockResolvedValue(2);
      prisma.$queryRaw
        .mockResolvedValueOnce([{ genre: 'Action' }])
        .mockResolvedValueOnce([{ language: 'en' }])
        .mockResolvedValueOnce([
          { id: 'm2' },
          { id: 'deleted-between-queries' },
          { id: 'm1' },
        ]);
      prisma.manga.findMany.mockResolvedValueOnce([{ id: 'm1' }, { id: 'm2' }]);

      const result = await service.catalog({
        sort: 'popular',
        page: 1,
      });

      expect(prisma.manga.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['m2', 'deleted-between-queries', 'm1'] } },
      });
      expect(result.items).toEqual([{ id: 'm2' }, { id: 'm1' }]);
    });

    it('passes all filter parameters to popular sort query and handles empty results', async () => {
      prisma.manga.count.mockResolvedValue(0);
      prisma.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      prisma.manga.findMany.mockResolvedValueOnce([]);

      const result = await service.catalog({
        q: 'bleach',
        genre: 'Shonen',
        language: 'pt-BR',
        status: MangaStatus.COMPLETED,
        sort: 'popular',
        page: 3,
      });

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
      expect(result.items).toEqual([]);
      expect(result.page).toBe(3);
    });
  });
});

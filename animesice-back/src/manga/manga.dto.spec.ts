import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MangaStatus } from '@prisma/client';
import {
  AvailabilityDto,
  CatalogQueryDto,
  ChapterImportDto,
  EntryPatchDto,
  LatestChaptersQueryDto,
  MangaAdminDto,
  MangaPatchDto,
  ProgressDto,
} from './manga.dto';

async function validateDto<T extends object>(
  cls: new () => T,
  raw: Record<string, unknown>,
) {
  const instance = plainToInstance(cls, raw);
  const errors = await validate(instance);
  return { instance, errors };
}

function errorProps(errors: Awaited<ReturnType<typeof validate>>) {
  return errors.map((e) => e.property);
}

describe('Manga DTOs', () => {
  describe('MangaAdminDto', () => {
    const validMinimal = {
      slug: 'one-piece-01',
      title: 'One Piece',
      synopsis: 'A pirate adventure.',
      status: MangaStatus.ONGOING,
      credits: 'Scan Team',
      sourceUrl: 'https://example.test/manga/one-piece',
      license: 'CC-BY-4.0',
    };

    it('accepts a valid minimal payload without optional fields', async () => {
      const { errors } = await validateDto(MangaAdminDto, validMinimal);
      expect(errors).toHaveLength(0);
    });

    it('accepts a full payload with valid optional fields and empty synopsis', async () => {
      const { errors } = await validateDto(MangaAdminDto, {
        ...validMinimal,
        synopsis: '',
        alternativeTitles: ['Wan Pisu'],
        author: 'Eiichiro Oda',
        artist: 'Eiichiro Oda',
        genres: ['Action', 'Adventure'],
        languages: ['pt-BR', 'en'],
        status: MangaStatus.COMPLETED,
        sourceUrl: 'http://example.test/manga/one-piece',
      });
      expect(errors).toHaveLength(0);
    });

    it.each([
      'alternativeTitles',
      'author',
      'artist',
      'genres',
      'languages',
    ] as const)('rejects null on optional field %s', async (field) => {
      const { errors } = await validateDto(MangaAdminDto, {
        ...validMinimal,
        [field]: null,
      });
      expect(errorProps(errors)).toContain(field);
    });

    it('enforces slug, title, synopsis, author, artist, credits, sourceUrl, license, and status rules', async () => {
      const { errors } = await validateDto(MangaAdminDto, {
        slug: 'Invalid_Slug!',
        title: '   ',
        synopsis: 'a'.repeat(10001),
        author: 'a'.repeat(201),
        artist: 'a'.repeat(201),
        status: 'INVALID_STATUS',
        credits: '   ',
        sourceUrl: 'ftp://example.test/manga',
        license: '  ',
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining([
          'slug',
          'title',
          'synopsis',
          'author',
          'artist',
          'status',
          'credits',
          'sourceUrl',
          'license',
        ]),
      );
    });

    it('enforces slug max length and url protocol requirements', async () => {
      const { errors } = await validateDto(MangaAdminDto, {
        ...validMinimal,
        slug: 'a'.repeat(121),
        title: 'a'.repeat(201),
        credits: 'a'.repeat(2001),
        sourceUrl: 'example.test/no-protocol',
        license: 'a'.repeat(501),
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining([
          'slug',
          'title',
          'credits',
          'sourceUrl',
          'license',
        ]),
      );
    });

    it('enforces array limits and element constraints on alternativeTitles, genres, and languages', async () => {
      const tooMany = await validateDto(MangaAdminDto, {
        ...validMinimal,
        alternativeTitles: Array.from({ length: 101 }, (_, i) => `Alt ${i}`),
        genres: Array.from({ length: 101 }, (_, i) => `Genre ${i}`),
        languages: Array.from({ length: 31 }, () => 'en'),
      });
      expect(errorProps(tooMany.errors)).toEqual(
        expect.arrayContaining(['alternativeTitles', 'genres', 'languages']),
      );

      const badItems = await validateDto(MangaAdminDto, {
        ...validMinimal,
        alternativeTitles: ['a'.repeat(201)],
        genres: ['g'.repeat(101)],
        languages: ['pt_BR', `en-${'a'.repeat(33)}`],
      });
      expect(errorProps(badItems.errors)).toEqual(
        expect.arrayContaining(['alternativeTitles', 'genres', 'languages']),
      );

      const nonArrays = await validateDto(MangaAdminDto, {
        ...validMinimal,
        alternativeTitles: 'not-an-array',
        genres: 'Action',
        languages: 'en',
      });
      expect(errorProps(nonArrays.errors)).toEqual(
        expect.arrayContaining(['alternativeTitles', 'genres', 'languages']),
      );
    });
  });

  describe('MangaPatchDto', () => {
    it('accepts an empty patch object', async () => {
      const { errors } = await validateDto(MangaPatchDto, {});
      expect(errors).toHaveLength(0);
    });

    it('accepts a full valid patch payload', async () => {
      const { errors } = await validateDto(MangaPatchDto, {
        languages: ['en', 'ja-JP'],
        title: 'Updated Title',
        alternativeTitles: ['Alt 1'],
        synopsis: 'Updated synopsis',
        author: 'Author Name',
        artist: 'Artist Name',
        genres: ['Drama'],
        status: MangaStatus.HIATUS,
        credits: 'Updated Credits',
        sourceUrl: 'https://example.test/updated',
        license: 'MIT',
      });
      expect(errors).toHaveLength(0);
    });

    it.each([
      'languages',
      'title',
      'alternativeTitles',
      'synopsis',
      'author',
      'artist',
      'genres',
      'status',
      'credits',
      'sourceUrl',
      'license',
    ] as const)('rejects null on optional patch field %s', async (field) => {
      const { errors } = await validateDto(MangaPatchDto, { [field]: null });
      expect(errorProps(errors)).toContain(field);
    });

    it('rejects invalid values and exceeded bounds across patch fields', async () => {
      const { errors } = await validateDto(MangaPatchDto, {
        languages: ['invalid_lang'],
        title: '   ',
        alternativeTitles: Array.from({ length: 101 }, () => 'x'),
        synopsis: 's'.repeat(10001),
        author: 'a'.repeat(201),
        artist: 'a'.repeat(201),
        genres: ['g'.repeat(101)],
        status: 'BOGUS',
        credits: '   ',
        sourceUrl: 'not-a-url',
        license: '   ',
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining([
          'languages',
          'title',
          'alternativeTitles',
          'synopsis',
          'author',
          'artist',
          'genres',
          'status',
          'credits',
          'sourceUrl',
          'license',
        ]),
      );
    });
  });

  describe('AvailabilityDto', () => {
    it('accepts booleans and rejects non-booleans or missing values', async () => {
      expect(
        (await validateDto(AvailabilityDto, { enabled: true })).errors,
      ).toHaveLength(0);
      expect(
        (await validateDto(AvailabilityDto, { enabled: false })).errors,
      ).toHaveLength(0);

      for (const bad of [{ enabled: 'true' }, { enabled: null }, {}]) {
        const { errors } = await validateDto(AvailabilityDto, bad);
        expect(errorProps(errors)).toContain('enabled');
      }
    });
  });

  describe('EntryPatchDto', () => {
    it('accepts empty object and valid booleans', async () => {
      expect((await validateDto(EntryPatchDto, {})).errors).toHaveLength(0);
      expect(
        (
          await validateDto(EntryPatchDto, {
            favorite: true,
            following: false,
          })
        ).errors,
      ).toHaveLength(0);
    });

    it('rejects null and non-boolean values', async () => {
      const { errors } = await validateDto(EntryPatchDto, {
        favorite: null,
        following: 'false',
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining(['favorite', 'following']),
      );
    });
  });

  describe('ProgressDto', () => {
    it('transforms numeric strings for page and validates bounds', async () => {
      const { instance, errors } = await validateDto(ProgressDto, {
        chapterId: 'one-piece:1:en',
        page: '5',
      });
      expect(errors).toHaveLength(0);
      expect(instance.page).toBe(5);
    });

    it('rejects empty chapterId and invalid page values', async () => {
      for (const bad of [
        { chapterId: '', page: 1 },
        { chapterId: null, page: 1 },
        { chapterId: 'c1', page: 0 },
        { chapterId: 'c1', page: -1 },
        { chapterId: 'c1', page: 1.5 },
        { chapterId: 'c1', page: 'abc' },
        { chapterId: 'c1', page: null },
      ]) {
        const { errors } = await validateDto(ProgressDto, bad);
        expect(errors.length).toBeGreaterThan(0);
      }
    });
  });

  describe('ChapterImportDto', () => {
    const validChapter = {
      number: '12.5',
      title: 'Chapter 12.5',
      language: 'pt-BR',
      credits: 'Scan Group',
      sourceUrl: 'https://example.test/ch/12-5',
      license: 'CC0',
    };

    it('transforms numeric chapter number and accepts zero or decimals', async () => {
      const { instance, errors } = await validateDto(
        ChapterImportDto,
        validChapter,
      );
      expect(errors).toHaveLength(0);
      expect(instance.number).toBe(12.5);

      const zero = await validateDto(ChapterImportDto, {
        ...validChapter,
        number: 0,
      });
      expect(zero.errors).toHaveLength(0);
    });

    it('rejects negative or non-numeric numbers, invalid language, blank strings, and bad URLs', async () => {
      const { errors } = await validateDto(ChapterImportDto, {
        number: -0.5,
        title: '   ',
        language: 'pt_BR',
        credits: '',
        sourceUrl: 'ftp://example.test/ch',
        license: '  ',
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining([
          'number',
          'title',
          'language',
          'credits',
          'sourceUrl',
          'license',
        ]),
      );

      const nonNumeric = await validateDto(ChapterImportDto, {
        ...validChapter,
        number: 'abc',
      });
      expect(errorProps(nonNumeric.errors)).toContain('number');
    });
  });

  describe('CatalogQueryDto', () => {
    it('defaults page to 1 and accepts omitted optional query fields', async () => {
      const { instance, errors } = await validateDto(CatalogQueryDto, {});
      expect(errors).toHaveLength(0);
      expect(instance.page).toBe(1);
    });

    it('transforms page and accepts valid filters and sort options', async () => {
      for (const sort of ['updated', 'popular', 'title'] as const) {
        const { instance, errors } = await validateDto(CatalogQueryDto, {
          q: 'naruto',
          genre: 'Action',
          language: 'en-US',
          status: MangaStatus.CANCELLED,
          sort,
          page: '3',
        });
        expect(errors).toHaveLength(0);
        expect(instance.page).toBe(3);
      }
    });

    it.each(['q', 'genre', 'language', 'sort'] as const)(
      'rejects null on optional query parameter %s',
      async (field) => {
        const { errors } = await validateDto(CatalogQueryDto, {
          [field]: null,
        });
        expect(errorProps(errors)).toContain(field);
      },
    );

    it('rejects invalid query values, limits, status, sort, and page', async () => {
      const { errors } = await validateDto(CatalogQueryDto, {
        q: 'q'.repeat(201),
        genre: 'g'.repeat(101),
        language: 'invalid_lang',
        status: 'INVALID',
        sort: 'newest',
        page: 0,
      });
      expect(errorProps(errors)).toEqual(
        expect.arrayContaining([
          'q',
          'genre',
          'language',
          'status',
          'sort',
          'page',
        ]),
      );

      const floatPage = await validateDto(CatalogQueryDto, { page: 2.5 });
      expect(errorProps(floatPage.errors)).toContain('page');
    });
  });

  describe('LatestChaptersQueryDto', () => {
    it('defaults limit to 12 and accepts omitted or boundary values', async () => {
      const omitted = await validateDto(LatestChaptersQueryDto, {});
      expect(omitted.errors).toHaveLength(0);
      expect(omitted.instance.limit).toBe(12);

      for (const limit of [1, 24, '6']) {
        const { instance, errors } = await validateDto(LatestChaptersQueryDto, {
          limit,
        });
        expect(errors).toHaveLength(0);
        expect(instance.limit).toBe(Number(limit));
      }
    });

    it('rejects out-of-range, fractional, and non-numeric limits', async () => {
      for (const limit of [0, -1, 25, 2.5, 'abc']) {
        const { errors } = await validateDto(LatestChaptersQueryDto, {
          limit,
        });
        expect(errorProps(errors)).toContain('limit');
      }
    });
  });
});

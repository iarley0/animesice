import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ExecutionContext,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { MangaStatus } from '@prisma/client';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaService } from './manga.service';
import { MangaImageStore } from './manga-image-store.service';
import {
  MangaAdminController,
  MangaController,
  MangaLibraryController,
} from './manga.controller';

interface MockResponse {
  setHeader: jest.Mock;
  status: jest.Mock;
  end: jest.Mock;
  json: jest.Mock;
  send: jest.Mock;
  _headers: Map<string, string | number>;
}

function createMockResponse(): MockResponse {
  const headers = new Map<string, string | number>();
  const res: MockResponse = {
    setHeader: jest.fn((key: string, value: string | number): MockResponse => {
      headers.set(key.toLowerCase(), value);
      return res;
    }),
    status: jest.fn((): MockResponse => res),
    end: jest.fn((): MockResponse => res),
    json: jest.fn((body: unknown) => body),
    send: jest.fn((body: unknown) => body),
    _headers: headers,
  };
  return res;
}

describe('Manga controllers & upload guard', () => {
  let publicController: MangaController;
  let libraryController: MangaLibraryController;
  let adminController: MangaAdminController;
  let store: any;

  let prisma: {
    manga: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
    };
    mangaChapter: {
      findFirst: jest.Mock;
      update: jest.Mock;
      findUnique: jest.Mock;
    };
    mangaPage: {
      findFirst: jest.Mock;
      count: jest.Mock;
      updateMany: jest.Mock;
    };
    mangaEntry: {
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    mangaProgress: {
      upsert: jest.Mock;
    };
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  let mangaService: {
    catalog: jest.Mock;
    latestChapters: jest.Mock;
    createManga: jest.Mock;
    importChapter: jest.Mock;
    refreshManga: jest.Mock;
  };

  const authReq = {
    user: { id: 'user-1', email: 'reader@test.dev', role: 'USER' },
  } as unknown as AuthenticatedRequest;

  beforeEach(async () => {
    prisma = {
      manga: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      mangaChapter: {
        findFirst: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
      },
      mangaPage: {
        findFirst: jest.fn(),
        count: jest.fn(),
        updateMany: jest.fn(),
      },
      mangaEntry: {
        findMany: jest.fn(),
        upsert: jest.fn(),
      },
      mangaProgress: {
        upsert: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };

    prisma.$transaction.mockImplementation(
      (fn: (tx: typeof prisma) => unknown) => fn(prisma),
    );

    mangaService = {
      catalog: jest.fn(),
      latestChapters: jest.fn(),
      createManga: jest.fn(),
      importChapter: jest.fn(),
      refreshManga: jest.fn(),
    };

    store = {
      get: jest.fn(),
      put: jest.fn(),
      isEnabled: jest.fn().mockReturnValue(false),
      objectKeyForHash: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [
        MangaController,
        MangaLibraryController,
        MangaAdminController,
      ],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: MangaService, useValue: mangaService },
        { provide: MangaImageStore, useValue: store },
      ],
    }).compile();

    publicController = module.get(MangaController);
    libraryController = module.get(MangaLibraryController);
    adminController = module.get(MangaAdminController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('MangaUploadLengthGuard', () => {
    const getGuard = () => {
      const guards = Reflect.getMetadata(
        GUARDS_METADATA,
        MangaAdminController.prototype.import,
      ) as Array<new () => { canActivate: (ctx: ExecutionContext) => boolean }>;
      return new guards[0]!();
    };

    const makeContext = (contentLength?: string): ExecutionContext =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({
            headers:
              contentLength === undefined
                ? {}
                : { 'content-length': contentLength },
          }),
        }),
      }) as unknown as ExecutionContext;

    it('aceita upload dentro do limite de 40 MiB', () => {
      const guard = getGuard();
      expect(guard.canActivate(makeContext('1'))).toBe(true);
      expect(guard.canActivate(makeContext(String(40 * 1024 * 1024)))).toBe(
        true,
      );
    });

    it.each([
      [undefined],
      ['0'],
      ['-5'],
      ['abc'],
      [String(40 * 1024 * 1024 + 1)],
    ])('rejeita content-length inválido (%s)', (len) => {
      const guard = getGuard();
      expect(() => guard.canActivate(makeContext(len))).toThrow(
        BadRequestException,
      );
    });
  });

  describe('MangaController (público)', () => {
    it('catalog repassa query para MangaService.catalog', async () => {
      const expected = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 24,
        genres: [],
        languages: [],
      };
      mangaService.catalog.mockResolvedValue(expected);
      const q = { q: 'solo', page: 1 };
      await expect(publicController.catalog(q)).resolves.toEqual(expected);
      expect(mangaService.catalog).toHaveBeenCalledWith(q);
    });

    it('latestChapters repassa o limit (com default 12) para MangaService.latestChapters', async () => {
      const expected = [{ chapterId: 'obra-a:1:pt-br' }];
      mangaService.latestChapters.mockResolvedValue(expected);
      await expect(
        publicController.latestChapters({ limit: 5 }),
      ).resolves.toEqual(expected);
      expect(mangaService.latestChapters).toHaveBeenCalledWith(5);

      await publicController.latestChapters({} as { limit: number });
      expect(mangaService.latestChapters).toHaveBeenLastCalledWith(12);
    });

    it('detail lança NotFoundException quando mangá não existe ou não tem capítulos', async () => {
      const res = createMockResponse();
      prisma.manga.findFirst.mockResolvedValueOnce(null);
      await expect(
        publicController.detail(
          'absent',
          undefined,
          res as unknown as Response,
        ),
      ).rejects.toThrow(NotFoundException);

      prisma.manga.findFirst.mockResolvedValueOnce({
        id: 'm1',
        slug: 'empty',
        chapters: [],
      });
      await expect(
        publicController.detail('empty', undefined, res as unknown as Response),
      ).rejects.toThrow(NotFoundException);
    });

    it('detail retorna 200 com ETag e 304 quando If-None-Match coincide', async () => {
      prisma.manga.findFirst.mockResolvedValue({
        id: 'm1',
        slug: 'obra-a',
        title: 'Obra A',
        chapters: [
          {
            id: 'obra-a:1:pt-br',
            number: 1,
            title: 'Cap 1',
            language: 'pt-br',
            _count: { pages: 4 },
          },
        ],
      });

      const res200 = createMockResponse();
      const body = await publicController.detail(
        'obra-a',
        undefined,
        res200 as unknown as Response,
      );
      expect(body).toBeUndefined();
      expect(res200.json).toHaveBeenCalledTimes(1);
      expect(res200.json).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'm1',
          slug: 'obra-a',
          title: 'Obra A',
          chapters: [
            {
              id: 'obra-a:1:pt-br',
              number: 1,
              title: 'Cap 1',
              language: 'pt-br',
              pageCount: 4,
            },
          ],
        }),
      );
      const etag = res200._headers.get('etag') as string;
      expect(etag).toBeTruthy();
      expect(res200._headers.get('cache-control')).toBe(
        'public, max-age=60, must-revalidate',
      );

      const res304 = createMockResponse();
      const body304 = await publicController.detail(
        'obra-a',
        etag,
        res304 as unknown as Response,
      );
      expect(body304).toBeUndefined();
      expect(res304._headers.get('etag')).toBe(etag);
      expect(res304._headers.get('cache-control')).toBe(
        'public, max-age=60, must-revalidate',
      );
      expect(res304.status).toHaveBeenCalledWith(304);
      expect(res304.end).toHaveBeenCalled();
      expect(res304.json).not.toHaveBeenCalled();
    });

    it('chapter retorna páginas mapeadas ou 404 quando ausente', async () => {
      prisma.mangaChapter.findFirst.mockResolvedValueOnce(null);
      await expect(
        publicController.chapter('obra-a', 'missing'),
      ).rejects.toThrow(NotFoundException);

      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'obra-a:1:pt-br',
        number: 1,
        title: 'Cap 1',
        language: 'pt-br',
        pages: [
          { id: 'p1', width: 800, height: 1200 },
          { id: 'p2', width: 800, height: 1200 },
        ],
      });
      const result = await publicController.chapter('obra a', 'obra-a:1:pt-br');
      expect(result).toEqual({
        id: 'obra-a:1:pt-br',
        number: 1,
        title: 'Cap 1',
        language: 'pt-br',
        pageCount: 2,
        pages: [
          {
            url: '/api/mangas/obra%20a/pages/p1',
            width: 800,
            height: 1200,
          },
          {
            url: '/api/mangas/obra%20a/pages/p2',
            width: 800,
            height: 1200,
          },
        ],
      });
    });

    it('page serve bytes com headers, 304 em ETag válido e 404 se ausente', async () => {
      const res404 = createMockResponse();
      prisma.mangaPage.findFirst.mockResolvedValueOnce(null);
      await expect(
        publicController.page(
          'obra-a',
          'missing',
          undefined,
          res404 as unknown as Response,
        ),
      ).rejects.toThrow(NotFoundException);

      const bytes = Buffer.from([1, 2, 3, 4]);
      prisma.mangaPage.findFirst.mockResolvedValue({
        id: 'p1',
        hash: 'abc123',
        mime: 'image/png',
        bytes,
      });

      const res200 = createMockResponse();
      const sent = await publicController.page(
        'obra-a',
        'p1',
        undefined,
        res200 as unknown as Response,
      );
      expect(sent).toBeUndefined();
      expect(res200.send).toHaveBeenCalledTimes(1);
      expect(res200.send).toHaveBeenCalledWith(bytes);
      expect(res200._headers.get('etag')).toBe('"abc123"');
      expect(res200._headers.get('cache-control')).toBe(
        'private, no-cache, must-revalidate',
      );
      expect(res200._headers.get('content-type')).toBe('image/png');
      expect(res200._headers.get('content-length')).toBe(4);
      expect(res200._headers.get('x-content-type-options')).toBe('nosniff');

      const res304 = createMockResponse();
      const sent304 = await publicController.page(
        'obra-a',
        'p1',
        '"abc123"',
        res304 as unknown as Response,
      );
      expect(sent304).toBeUndefined();
      expect(res304._headers.get('etag')).toBe('"abc123"');
      expect(res304._headers.get('cache-control')).toBe(
        'private, no-cache, must-revalidate',
      );
      expect(res304._headers.get('content-type')).toBe('image/png');
      expect(res304._headers.get('content-length')).toBe(4);
      expect(res304._headers.get('x-content-type-options')).toBe('nosniff');
      expect(res304.status).toHaveBeenCalledWith(304);
      expect(res304.end).toHaveBeenCalled();
      expect(res304.send).not.toHaveBeenCalled();
    });

    it('page serve via storage e não busca o objeto em 304', async () => {
      const bytes = Buffer.from([10, 11, 12]);
      const key = 'manga-pages/de/def456.webp';
      store.get.mockResolvedValue(bytes);
      prisma.mangaPage.findFirst.mockResolvedValue({
        id: 'p2',
        hash: 'def456',
        mime: 'image/webp',
        size: 3,
        bytes: null,
        storageKey: key,
      });

      const res200 = createMockResponse();
      await publicController.page(
        'obra-a',
        'p2',
        undefined,
        res200 as unknown as Response,
      );
      expect(store.get).toHaveBeenCalledWith(key);
      expect(res200.send).toHaveBeenCalledWith(bytes);
      expect(res200._headers.get('etag')).toBe('"def456"');
      expect(res200._headers.get('content-type')).toBe('image/webp');
      expect(res200._headers.get('content-length')).toBe(3);

      store.get.mockClear();
      const res304 = createMockResponse();
      await publicController.page(
        'obra-a',
        'p2',
        '"def456"',
        res304 as unknown as Response,
      );
      expect(store.get).not.toHaveBeenCalled();
      expect(res304.status).toHaveBeenCalledWith(304);
    });

    it('page falha com erro interno se a linha não tem conteúdo', async () => {
      prisma.mangaPage.findFirst.mockResolvedValue({
        id: 'p3',
        hash: 'abc',
        mime: 'image/webp',
        size: null,
        bytes: null,
        storageKey: null,
      });
      await expect(
        publicController.page(
          'obra-a',
          'p3',
          undefined,
          createMockResponse() as unknown as Response,
        ),
      ).rejects.toThrow(InternalServerErrorException);
      expect(store.get).not.toHaveBeenCalled();
    });
  });

  describe('MangaLibraryController (/me/mangas)', () => {
    it('list define private no-store e formata entradas da biblioteca', async () => {
      const res = createMockResponse();
      prisma.mangaEntry.findMany.mockResolvedValue([
        {
          userId: 'user-1',
          mangaId: 'm1',
          favorite: true,
          following: false,
          manga: { id: 'm1', slug: 'obra-a' },
          progress: [
            {
              chapterId: 'c1',
              page: 2,
              completed: false,
              chapter: {
                number: 2,
                title: 'Cap 2',
                _count: { pages: 4 },
              },
            },
          ],
        },
      ]);

      const result = await libraryController.list(
        authReq,
        res as unknown as Response,
      );
      expect(res._headers.get('cache-control')).toBe('private, no-store');
      expect(result).toEqual([
        {
          manga: { id: 'm1', slug: 'obra-a' },
          userId: 'user-1',
          mangaId: 'm1',
          favorite: true,
          following: false,
          progress: [
            {
              chapterId: 'c1',
              page: 2,
              completed: false,
              chapter: { number: 2, title: 'Cap 2', pageCount: 4 },
            },
          ],
        },
      ]);
    });

    it('patch valida body vazio, 404 e faz upsert com defaults booleanos', async () => {
      const res = createMockResponse();
      await expect(
        libraryController.patch(
          authReq,
          'obra-a',
          {},
          res as unknown as Response,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(res._headers.get('cache-control')).toBe('private, no-store');

      prisma.manga.findFirst.mockResolvedValueOnce(null);
      await expect(
        libraryController.patch(
          authReq,
          'absent',
          { favorite: true },
          res as unknown as Response,
        ),
      ).rejects.toThrow(NotFoundException);

      prisma.manga.findFirst.mockResolvedValue({ id: 'm1' });
      prisma.mangaEntry.upsert.mockResolvedValue({
        userId: 'user-1',
        mangaId: 'm1',
        favorite: true,
        following: false,
      });
      await libraryController.patch(
        authReq,
        'obra-a',
        { favorite: true },
        res as unknown as Response,
      );
      expect(prisma.mangaEntry.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ favorite: true, following: false }),
          update: { favorite: true },
        }),
      );

      await libraryController.patch(
        authReq,
        'obra-a',
        { following: true },
        res as unknown as Response,
      );
      expect(prisma.mangaEntry.upsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ favorite: false, following: true }),
          update: { following: true },
        }),
      );
    });

    it('progress trata capítulo ausente, página fora do limite, progresso parcial e conclusão', async () => {
      const res = createMockResponse();
      prisma.mangaChapter.findFirst.mockResolvedValueOnce(null);
      await expect(
        libraryController.progress(
          authReq,
          'obra-a',
          { chapterId: 'missing', page: 1 },
          res as unknown as Response,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(res._headers.get('cache-control')).toBe('private, no-store');

      // Capítulo sem páginas (max order = 0)
      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
        pages: [],
      });
      await expect(
        libraryController.progress(
          authReq,
          'obra-a',
          { chapterId: 'c1', page: 1 },
          res as unknown as Response,
        ),
      ).rejects.toThrow(BadRequestException);

      // Página > última página
      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
        pages: [{ order: 3 }],
      });
      await expect(
        libraryController.progress(
          authReq,
          'obra-a',
          { chapterId: 'c1', page: 4 },
          res as unknown as Response,
        ),
      ).rejects.toThrow(BadRequestException);

      // Página intermediária (não concluída)
      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
        pages: [{ order: 3 }],
      });
      prisma.mangaEntry.upsert.mockResolvedValue({});
      prisma.mangaProgress.upsert.mockResolvedValue({
        page: 2,
        completed: false,
      });
      await libraryController.progress(
        authReq,
        'obra-a',
        { chapterId: 'c1', page: 2 },
        res as unknown as Response,
      );
      expect(prisma.mangaProgress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ page: 2, completed: false }),
          update: { page: 2 },
        }),
      );

      // Última página (marca completed=true em create e update)
      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
        pages: [{ order: 3 }],
      });
      prisma.mangaProgress.upsert.mockResolvedValue({
        page: 3,
        completed: true,
      });
      await libraryController.progress(
        authReq,
        'obra-a',
        { chapterId: 'c1', page: 3 },
        res as unknown as Response,
      );
      expect(prisma.mangaProgress.upsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ page: 3, completed: true }),
          update: { page: 3, completed: true },
        }),
      );
    });
  });

  describe('MangaAdminController (/admin/mangas)', () => {
    it('list define private no-store e achata pageCount nos capítulos', async () => {
      const res = createMockResponse();
      prisma.manga.findMany.mockResolvedValue([
        {
          id: 'm1',
          slug: 'obra-a',
          chapters: [
            { id: 'c1', number: 1, language: 'pt-br', _count: { pages: 5 } },
          ],
        },
      ]);

      const result = await adminController.list(res as unknown as Response);
      expect(res._headers.get('cache-control')).toBe('private, no-store');
      expect(result).toEqual([
        {
          id: 'm1',
          slug: 'obra-a',
          chapters: [{ id: 'c1', number: 1, language: 'pt-br', pageCount: 5 }],
        },
      ]);
    });

    it('create delega criação ao MangaService.createManga', async () => {
      const dto = {
        slug: 'obra-a',
        title: 'Obra A',
        synopsis: 'Sinopse',
        status: MangaStatus.ONGOING,
      };
      mangaService.createManga.mockResolvedValue({ id: 'm1', ...dto });
      await expect(adminController.create(dto)).resolves.toMatchObject({
        id: 'm1',
        slug: 'obra-a',
      });
      expect(mangaService.createManga).toHaveBeenCalledWith(dto);
    });

    it('patch rejeita corpo vazio ou somente languages, trata 404 e normaliza campos', async () => {
      await expect(adminController.patch('obra-a', {})).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        adminController.patch('obra-a', { languages: ['pt-BR'] }),
      ).rejects.toThrow(BadRequestException);

      prisma.manga.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        adminController.patch('missing', { title: ' Novo ' }),
      ).rejects.toThrow(NotFoundException);

      prisma.manga.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.manga.findUnique.mockResolvedValueOnce({
        id: 'm1',
        slug: 'obra-a',
        title: 'Novo',
      });
      const updated = await adminController.patch('obra-a', {
        title: ' Novo ',
        synopsis: ' Sinopse ',
        author: '   ',
        artist: ' Artista ',
        alternativeTitles: [' Alt 1 ', '', 'Alt 1'],
        genres: [' Ação ', ' ', 'Ação'],
      });
      expect(updated).toMatchObject({ id: 'm1', title: 'Novo' });
      expect(prisma.manga.updateMany).toHaveBeenLastCalledWith({
        where: { slug: 'obra-a' },
        data: {
          title: 'Novo',
          synopsis: 'Sinopse',
          author: null,
          artist: 'Artista',
          alternativeTitles: ['Alt 1'],
          genres: ['Ação'],
        },
      });

      prisma.manga.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.manga.findUnique.mockResolvedValueOnce({ id: 'm1' });
      await adminController.patch('obra-a', {
        author: ' Autor ',
        artist: '  ',
        status: MangaStatus.COMPLETED,
      });
      expect(prisma.manga.updateMany).toHaveBeenLastCalledWith({
        where: { slug: 'obra-a' },
        data: {
          author: 'Autor',
          artist: null,
          status: MangaStatus.COMPLETED,
        },
      });
    });

    it('availability trata 404 e atualiza visibilidade do mangá', async () => {
      prisma.manga.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        adminController.availability('missing', { enabled: false }),
      ).rejects.toThrow(NotFoundException);

      prisma.manga.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.manga.findUnique.mockResolvedValueOnce({
        id: 'm1',
        slug: 'obra-a',
        enabled: false,
      });
      await expect(
        adminController.availability('obra-a', { enabled: false }),
      ).resolves.toMatchObject({ enabled: false });
    });

    it('import valida presença/tamanho total de arquivos e retorna chapter com pageCount', async () => {
      const body = {
        number: 1,
        title: 'Cap 1',
        language: 'pt-BR',
      };
      const req = {} as Request;

      await expect(
        adminController.import('obra-a', req, body, []),
      ).rejects.toThrow(BadRequestException);

      await expect(
        adminController.import('obra-a', req, body, [
          { size: 40 * 1024 * 1024 + 1 } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);

      const file = {
        size: 128,
        buffer: Buffer.from([1, 2, 3]),
        mimetype: 'image/png',
      } as Express.Multer.File;
      mangaService.importChapter.mockResolvedValue({
        id: 'obra-a:1:pt-br',
        number: 1,
      });
      prisma.mangaPage.count.mockResolvedValue(2);

      const imported = await adminController.import('obra-a', req, body, [
        file,
      ]);
      expect(imported).toEqual({
        id: 'obra-a:1:pt-br',
        number: 1,
        pageCount: 2,
      });
      expect(mangaService.importChapter).toHaveBeenCalledWith(
        'obra-a',
        {
          title: 'Cap 1',
          language: 'pt-BR',
          number: 1,
        },
        [{ buffer: file.buffer, mime: 'image/png' }],
      );
    });

    it('chapterStatus trata 404 e propaga enabled em capítulo, páginas e refreshManga', async () => {
      prisma.mangaChapter.findFirst.mockResolvedValueOnce(null);
      await expect(
        adminController.chapterStatus('obra-a', 'missing', { enabled: false }),
      ).rejects.toThrow(NotFoundException);

      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
      });
      prisma.mangaChapter.findUnique.mockResolvedValueOnce({
        id: 'c1',
        enabled: false,
      });

      const updated = await adminController.chapterStatus('obra-a', 'c1', {
        enabled: false,
      });
      expect(updated).toEqual({ id: 'c1', enabled: false });
      expect(prisma.mangaChapter.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { enabled: false },
      });
      expect(prisma.mangaPage.updateMany).toHaveBeenCalledWith({
        where: { chapterId: 'c1' },
        data: { enabled: false },
      });
      expect(mangaService.refreshManga).toHaveBeenCalledWith(prisma, 'm1');
    });

    it('removeChapter trata 404 e faz soft-delete transacional de capítulo e páginas', async () => {
      prisma.mangaChapter.findFirst.mockResolvedValueOnce(null);
      await expect(
        adminController.removeChapter('obra-a', 'missing'),
      ).rejects.toThrow(NotFoundException);

      prisma.mangaChapter.findFirst.mockResolvedValueOnce({
        id: 'c1',
        mangaId: 'm1',
      });
      const removed = await adminController.removeChapter('obra-a', 'c1');
      expect(removed).toEqual({ id: 'c1', enabled: false });
      expect(prisma.mangaChapter.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { enabled: false },
      });
      expect(prisma.mangaPage.updateMany).toHaveBeenCalledWith({
        where: { chapterId: 'c1' },
        data: { enabled: false },
      });
      expect(mangaService.refreshManga).toHaveBeenCalledWith(prisma, 'm1');
    });
  });
});

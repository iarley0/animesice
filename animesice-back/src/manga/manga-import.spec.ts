import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MangaStatus } from '@prisma/client';
import { fetchBytesSafe } from './auto-ingest/auto-ingest.service';
import { convertPageImage } from './catalog-prep/convert';
import {
  MangaImportAvailabilityDto,
  MangaImportCreateDto,
  MangaImportPatchDto,
} from './manga-import.dto';
import { MangaImportService } from './manga-import.service';
import { MangaService } from './manga.service';

jest.mock('./auto-ingest/auto-ingest.service', () => ({
  fetchBytesSafe: jest.fn(),
}));
jest.mock('./catalog-prep/convert', () => ({
  convertPageImage: jest.fn(),
}));

const mockedFetch = fetchBytesSafe as jest.MockedFunction<
  typeof fetchBytesSafe
>;
const mockedConvert = convertPageImage as jest.MockedFunction<
  typeof convertPageImage
>;

function makePrisma() {
  return {
    mangaImportSource: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
}

function makeManga() {
  return { importSeedChapter: jest.fn() };
}

const source = {
  id: 'imp-1',
  slug: 'parte-1',
  title: 'Parte 1',
  synopsis: 'Uma HQ',
  coverUrl: 'https://cdn.example.com/cover.jpg',
  sourceLabel: null,
  pageUrlTemplate: 'https://cdn.example.com/pages/{{page}}.jpg',
  pageStart: 1,
  pageCount: 3,
  zeroPad: 2,
  pagesPerChapter: 2,
  chapterTitle: 'Capítulo',
  language: 'pt-BR',
  enabled: true,
  lastImportedAt: null,
  lastError: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('MangaImportService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let manga: ReturnType<typeof makeManga>;
  let service: MangaImportService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = makePrisma();
    manga = makeManga();
    service = new MangaImportService(
      prisma as never,
      manga as unknown as MangaService,
    );
    mockedFetch.mockImplementation(async (url) =>
      Buffer.from(`raw:${url}`, 'utf8'),
    );
    mockedConvert.mockImplementation(async (buffer) => [buffer]);
    manga.importSeedChapter.mockImplementation(async () => ({ id: 'ch' }));
    prisma.mangaImportSource.update.mockResolvedValue({});
  });

  it('não executa importação automática em NODE_ENV=test', async () => {
    await service.onModuleInit();
    expect(prisma.mangaImportSource.findMany).not.toHaveBeenCalled();
  });

  it('rejeita template sem {{page}}', async () => {
    await expect(
      service.create({
        slug: 'parte-2',
        title: 'Parte 2',
        pageUrlTemplate: 'https://cdn.example.com/pages/1.jpg',
        pageCount: 5,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.mangaImportSource.create).not.toHaveBeenCalled();
  });

  it('cria receita e dispara importação em segundo plano', async () => {
    prisma.mangaImportSource.create.mockResolvedValue(source);
    const run = jest.spyOn(service, 'run').mockResolvedValue({
      id: 'imp-1',
      slug: 'parte-1',
      chapters: 0,
      pages: 0,
      error: null,
    });

    const created = await service.create({
      slug: 'parte-1',
      title: 'Parte 1',
      pageUrlTemplate: source.pageUrlTemplate,
      pageCount: 3,
      enabled: false,
    });

    expect(created).toBe(source);
    expect(run).not.toHaveBeenCalled();
    expect(prisma.mangaImportSource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: 'parte-1',
          pageStart: 1,
          zeroPad: 0,
          pagesPerChapter: 50,
          chapterTitle: 'Capítulo',
          language: 'pt-br',
          enabled: false,
        }),
      }),
    );
  });

  it('dispara importação ao criar receita ativa', async () => {
    prisma.mangaImportSource.create.mockResolvedValue(source);
    const run = jest.spyOn(service, 'run').mockResolvedValue({
      id: 'imp-1',
      slug: 'parte-1',
      chapters: 0,
      pages: 0,
      error: null,
    });

    await service.create({
      slug: 'parte-1',
      title: 'Parte 1',
      pageUrlTemplate: source.pageUrlTemplate,
      pageCount: 3,
    });

    expect(run).toHaveBeenCalledWith('imp-1');
  });

  it('lista, atualiza, altera disponibilidade e remove receitas', async () => {
    prisma.mangaImportSource.findMany.mockResolvedValue([source]);
    prisma.mangaImportSource.update.mockResolvedValue(source);
    prisma.mangaImportSource.delete.mockResolvedValue(source);

    expect(await service.list()).toEqual([source]);
    expect(
      await service.update('imp-1', {
        coverUrl: null,
        pageUrlTemplate: 'https://cdn.example.com/{{page}}.webp',
      }),
    ).toEqual(source);
    expect(await service.setAvailability('imp-1', { enabled: false })).toEqual(
      source,
    );
    expect(await service.remove('imp-1')).toEqual({
      id: 'imp-1',
      deleted: true,
    });
    expect(prisma.mangaImportSource.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { enabled: false } }),
    );
  });

  it('rejeita atualização vazia e template inválido', async () => {
    await expect(service.update('imp-1', {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.update('imp-1', {
        pageUrlTemplate: 'https://cdn.example.com/a.jpg',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('propaga NotFoundException quando receita não existe', async () => {
    prisma.mangaImportSource.update.mockRejectedValue({ code: 'P2025' });
    prisma.mangaImportSource.delete.mockRejectedValue({ code: 'P2025' });

    await expect(
      service.update('missing', { title: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.setAvailability('missing', { enabled: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('baixa páginas em ordem, divide em capítulos e grava no Manga nativo', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue(source);

    const result = await service.run('imp-1');

    expect(result).toEqual({
      id: 'imp-1',
      slug: 'parte-1',
      chapters: 2,
      pages: 3,
      error: null,
    });
    expect(mockedFetch).toHaveBeenCalledTimes(3);
    expect(mockedFetch.mock.calls.map(([url]) => url)).toEqual([
      'https://cdn.example.com/pages/01.jpg',
      'https://cdn.example.com/pages/02.jpg',
      'https://cdn.example.com/pages/03.jpg',
    ]);
    expect(manga.importSeedChapter).toHaveBeenCalledTimes(2);
    expect(manga.importSeedChapter).toHaveBeenNthCalledWith(
      1,
      'parte-1',
      { number: 1, title: 'Capítulo 1', language: 'pt-BR' },
      [
        {
          buffer: Buffer.from('raw:https://cdn.example.com/pages/01.jpg'),
          mime: 'image/webp',
        },
        {
          buffer: Buffer.from('raw:https://cdn.example.com/pages/02.jpg'),
          mime: 'image/webp',
        },
      ],
      expect.objectContaining({
        slug: 'parte-1',
        title: 'Parte 1',
        coverUrl: 'https://cdn.example.com/cover.jpg',
        status: MangaStatus.COMPLETED,
      }),
    );
    expect(manga.importSeedChapter).toHaveBeenNthCalledWith(
      2,
      'parte-1',
      { number: 2, title: 'Capítulo 2', language: 'pt-BR' },
      [
        {
          buffer: Buffer.from('raw:https://cdn.example.com/pages/03.jpg'),
          mime: 'image/webp',
        },
      ],
      expect.anything(),
    );
    expect(prisma.mangaImportSource.update).toHaveBeenCalledWith({
      where: { id: 'imp-1' },
      data: { lastImportedAt: expect.any(Date), lastError: null },
    });
  });

  it('usa título do capítulo sem sufixo quando cabe em um capítulo', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue({
      ...source,
      pageCount: 2,
      pagesPerChapter: 80,
    });

    await service.run('imp-1');

    expect(manga.importSeedChapter).toHaveBeenCalledWith(
      'parte-1',
      { number: 1, title: 'Capítulo', language: 'pt-BR' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('registra erro e não marca importação como concluída quando uma página falha', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue(source);
    mockedFetch.mockRejectedValue(new Error('HTTP 404'));

    const result = await service.run('imp-1');

    expect(result.error).toBe('HTTP 404');
    expect(prisma.mangaImportSource.update).toHaveBeenCalledWith({
      where: { id: 'imp-1' },
      data: { lastError: 'HTTP 404' },
    });
    expect(manga.importSeedChapter).not.toHaveBeenCalled();
  });

  it('rejeita execução de receita inexistente ou desativada', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValueOnce(null);
    await expect(service.run('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    prisma.mangaImportSource.findUnique.mockResolvedValueOnce({
      ...source,
      enabled: false,
    });
    await expect(service.run('imp-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('executa importações pendentes no boot fora de teste', async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    prisma.mangaImportSource.findMany.mockResolvedValue([{ id: 'imp-1' }]);
    const run = jest.spyOn(service, 'run').mockResolvedValue({
      id: 'imp-1',
      slug: 'parte-1',
      chapters: 0,
      pages: 0,
      error: null,
    });
    try {
      await service.onModuleInit();
      expect(run).toHaveBeenCalledWith('imp-1');
    } finally {
      process.env.NODE_ENV = original;
    }
  });

  it('não derruba o boot se a consulta de pendentes falhar', async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    prisma.mangaImportSource.findMany.mockRejectedValue(new Error('db down'));
    try {
      await expect(service.onModuleInit()).resolves.toBeUndefined();
    } finally {
      process.env.NODE_ENV = original;
    }
  });

  it('não duplica importação concorrente da mesma receita', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue(source);
    service['running'].add('imp-1');
    try {
      expect(await service.run('imp-1')).toEqual({
        id: 'imp-1',
        slug: 'parte-1',
        chapters: 0,
        pages: 0,
        error: 'Importação já em andamento',
      });
      expect(mockedFetch).not.toHaveBeenCalled();
    } finally {
      service['running'].delete('imp-1');
    }
  });

  it('não contabiliza capítulos já existentes', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue(source);
    manga.importSeedChapter.mockResolvedValue(null);

    expect(await service.run('imp-1')).toEqual({
      id: 'imp-1',
      slug: 'parte-1',
      chapters: 0,
      pages: 0,
      error: null,
    });
  });

  it('registra falha assíncrona sem derrubar criação nem boot', async () => {
    prisma.mangaImportSource.create.mockResolvedValue(source);
    const run = jest
      .spyOn(service, 'run')
      .mockRejectedValue(new Error('async failed'));

    await service.create({
      slug: 'parte-1',
      title: 'Parte 1',
      pageUrlTemplate: source.pageUrlTemplate,
      pageCount: 3,
    });

    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    prisma.mangaImportSource.findMany.mockResolvedValue([{ id: 'imp-1' }]);
    try {
      await service.onModuleInit();
    } finally {
      process.env.NODE_ENV = original;
    }
    await new Promise((resolve) => setImmediate(resolve));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('trata erro não-Error e propaga erros inesperados do banco', async () => {
    prisma.mangaImportSource.findUnique.mockResolvedValue(source);
    mockedFetch.mockRejectedValue('boom');
    expect((await service.run('imp-1')).error).toBe('boom');

    prisma.mangaImportSource.update.mockRejectedValue(new Error('db write'));
    await expect(service.update('imp-1', { title: 'x' })).rejects.toThrow(
      'db write',
    );
    await expect(
      service.setAvailability('imp-1', { enabled: true }),
    ).rejects.toThrow('db write');
    prisma.mangaImportSource.delete.mockRejectedValue(new Error('db write'));
    await expect(service.remove('imp-1')).rejects.toThrow('db write');
  });
});

describe('MangaImport DTOs', () => {
  it('aceita receita válida e rejeita template sem marcador ou http', async () => {
    const valid = plainToInstance(MangaImportCreateDto, {
      slug: 'parte-2',
      title: 'Parte 2',
      pageUrlTemplate: 'https://cdn.example.com/{{page}}.jpg',
      pageCount: 177,
      coverUrl: 'https://cdn.example.com/cover.jpg',
    });
    expect(await validate(valid)).toHaveLength(0);

    const missingMarker = plainToInstance(MangaImportCreateDto, {
      slug: 'parte-2',
      title: 'Parte 2',
      pageUrlTemplate: 'https://cdn.example.com/1.jpg',
      pageCount: 1,
    });
    expect((await validate(missingMarker)).map((e) => e.property)).toContain(
      'pageUrlTemplate',
    );

    const insecure = plainToInstance(MangaImportCreateDto, {
      slug: 'parte-2',
      title: 'Parte 2',
      pageUrlTemplate: 'http://cdn.example.com/{{page}}.jpg',
      pageCount: 1,
    });
    expect((await validate(insecure)).map((e) => e.property)).toContain(
      'pageUrlTemplate',
    );
  });

  it('aceita PATCH parcial e availability', async () => {
    expect(
      await validate(plainToInstance(MangaImportPatchDto, { coverUrl: null })),
    ).toHaveLength(0);
    expect(
      await validate(
        plainToInstance(MangaImportAvailabilityDto, { enabled: false }),
      ),
    ).toHaveLength(0);
  });
});

import { ConflictException, NotFoundException } from '@nestjs/common';
import { AudioType } from '@prisma/client';
import { AdminService } from '@/admin/admin.service';
import { AniListMedia } from '@/admin/anilist.service';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: any;
  let anilistService: any;
  let notificationService: any;

  const anime = { id: 'a1', slug: 'naruto', title: 'Naruto' };

  beforeEach(() => {
    prisma = {
      anime: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      episode: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      genre: {
        findUnique: jest.fn(),
        create: jest.fn(),
        upsert: jest.fn(),
      },
      userCard: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
      card: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    anilistService = { fetchMedia: jest.fn(), searchMedia: jest.fn() };
    notificationService = {
      notifyNewEpisode: jest.fn().mockResolvedValue(undefined),
    };
    service = new AdminService(prisma, anilistService, notificationService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('createExternalAnime', () => {
    it('busca título e capa do AniList quando recebe apenas o link', async () => {
      prisma.anime.findFirst.mockResolvedValue(null);
      prisma.anime.findUnique.mockResolvedValue(null);
      anilistService.fetchMedia.mockResolvedValue({
        id: 123,
        title: { english: 'Frieren', romaji: 'Sousou no Frieren' },
        coverImage: { large: 'https://img.test/cover.jpg' },
      });
      prisma.anime.create.mockImplementation(({ data }: { data: object }) =>
        Promise.resolve(data),
      );

      const result = await service.createExternalAnime({
        url: 'https://anilist.co/manga/123/frieren/',
      });

      expect(anilistService.fetchMedia).toHaveBeenCalledWith(123);
      expect(result).toMatchObject({
        title: 'Frieren',
        coverImage: 'https://img.test/cover.jpg',
        anilistId: 123,
      });
    });

    it('busca capa do MAL preservando título informado', async () => {
      const originalClientId = process.env.MAL_CLIENT_ID;
      process.env.MAL_CLIENT_ID = 'test-client';
      prisma.anime.findFirst.mockResolvedValue(null);
      prisma.anime.create.mockImplementation(({ data }: { data: object }) =>
        Promise.resolve(data),
      );
      const timeoutSpy = jest.spyOn(AbortSignal, 'timeout');
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({
          title: 'Título do MAL',
          main_picture: { large: 'https://img.test/mal-cover.jpg' },
        }),
      } as Response);

      try {
        const result = await service.createExternalAnime({
          url: 'https://myanimelist.net/anime/123/test',
          title: 'Título informado',
        });

        expect(result).toMatchObject({
          title: 'Título informado',
          coverImage: 'https://img.test/mal-cover.jpg',
        });
        expect(timeoutSpy).toHaveBeenCalledWith(10_000);
      } finally {
        fetchSpy.mockRestore();
        timeoutSpy.mockRestore();
        if (originalClientId === undefined) delete process.env.MAL_CLIENT_ID;
        else process.env.MAL_CLIENT_ID = originalClientId;
      }
    });

    it('cria com título informado se a busca opcional de capa no MAL falhar', async () => {
      const originalClientId = process.env.MAL_CLIENT_ID;
      process.env.MAL_CLIENT_ID = 'test-client';
      prisma.anime.findFirst.mockResolvedValue(null);
      prisma.anime.create.mockImplementation(({ data }: { data: object }) =>
        Promise.resolve(data),
      );
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockRejectedValue(new Error('MAL indisponível'));

      try {
        const result = await service.createExternalAnime({
          url: 'https://myanimelist.net/anime/123/test',
          title: 'Título informado',
        });

        expect(result).toMatchObject({
          title: 'Título informado',
          coverImage: undefined,
        });
      } finally {
        fetchSpy.mockRestore();
        if (originalClientId === undefined) delete process.env.MAL_CLIENT_ID;
        else process.env.MAL_CLIENT_ID = originalClientId;
      }
    });
  });

  describe('createAnime', () => {
    it('cria anime com sucesso e conecta os gêneros', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.anime.create.mockResolvedValue({ id: 'a1', slug: 'naruto' });

      const result = await service.createAnime({
        slug: 'naruto',
        title: 'Naruto',
        genreSlugs: ['acao'],
      });

      expect(result).toEqual({ id: 'a1', slug: 'naruto' });
      const data = prisma.anime.create.mock.calls[0][0].data;
      expect(data.genres).toEqual({ connect: [{ slug: 'acao' }] });
      expect(data.audio).toBe(AudioType.LEGENDADO);
    });

    it('define áudio DUBLADO quando o título contém "dublado"', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.anime.create.mockResolvedValue({});

      await service.createAnime({
        slug: 'naruto-dublado',
        title: 'Naruto Dublado',
      });

      expect(prisma.anime.create.mock.calls[0][0].data.audio).toBe(
        AudioType.DUBLADO,
      );
    });

    it('lança ConflictException quando o slug já existe', async () => {
      prisma.anime.findUnique.mockResolvedValue({ id: 'a1', slug: 'naruto' });

      await expect(
        service.createAnime({ slug: 'naruto', title: 'Naruto' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('updateAnime', () => {
    it('atualiza anime com sucesso e recalcula o áudio', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.anime.update.mockResolvedValue({
        id: 'a1',
        title: 'Naruto Dublado',
      });

      const result = await service.updateAnime('naruto', {
        title: 'Naruto Dublado',
      });

      expect(result.title).toBe('Naruto Dublado');
      expect(prisma.anime.update.mock.calls[0][0].data.audio).toBe(
        AudioType.DUBLADO,
      );
    });

    it('substitui os gêneros quando genreSlugs é informado', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.anime.update.mockResolvedValue({});

      await service.updateAnime('naruto', { genreSlugs: ['acao'] });

      expect(prisma.anime.update.mock.calls[0][0].data.genres).toEqual({
        set: [{ slug: 'acao' }],
      });
    });

    it('não altera genres quando genreSlugs não é informado', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.anime.update.mockResolvedValue({});

      await service.updateAnime('naruto', { title: 'Naruto Shippuden' });

      expect(prisma.anime.update.mock.calls[0][0].data.genres).toBeUndefined();
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAnime('inexistente', {} as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('salva e normaliza aliases localizados (pt-BR manual e en) no updateAnime', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.anime.update.mockResolvedValue({
        ...anime,
        aliases: [
          { locale: 'ptBR', title: 'Ataque dos Titãs', isPrimary: true },
          { locale: 'en', title: 'Attack on Titan', isPrimary: true },
          { locale: 'jaLatn', title: 'Shingeki no Kyojin', isPrimary: true },
          { locale: 'ja', title: '進撃の巨人', isPrimary: true },
        ],
      });

      const result = await service.updateAnime('naruto', {
        aliases: [
          { locale: 'pt-BR', title: '   ' },
          { locale: 'pt-BR', title: '  Ataque dos Titãs  ', isPrimary: true },
          { locale: 'pt-BR', title: 'ataque dos titãs', isPrimary: true },
          { locale: 'en', title: 'Attack on Titan', isPrimary: true },
          { locale: 'ja-Latn', title: 'Shingeki no Kyojin', isPrimary: true },
          { locale: 'ja', title: '進撃の巨人' },
        ],
      });

      expect(prisma.anime.update.mock.calls[0][0].data.aliases).toEqual({
        deleteMany: { locale: { in: ['en', 'ptBR'] } },
        create: [
          {
            locale: 'ptBR',
            title: 'Ataque dos Titãs',
            normalizedTitle: 'ataque dos titãs',
            source: 'MANUAL',
            kind: 'MAIN',
            isPrimary: true,
          },
          {
            locale: 'en',
            title: 'Attack on Titan',
            normalizedTitle: 'attack on titan',
            source: 'MANUAL',
            kind: 'MAIN',
            isPrimary: true,
          },
          {
            locale: 'jaLatn',
            title: 'Shingeki no Kyojin',
            normalizedTitle: 'shingeki no kyojin',
            source: 'MANUAL',
            kind: 'MAIN',
            isPrimary: true,
          },
          {
            locale: 'ja',
            title: '進撃の巨人',
            normalizedTitle: '進撃の巨人',
            source: 'MANUAL',
            kind: 'MAIN',
            isPrimary: true,
          },
        ],
      });
      expect(result.aliases.map((a) => a.locale)).toEqual([
        'pt-BR',
        'en',
        'ja-Latn',
        'ja',
      ]);
    });
  });

  describe('getAnimeForAdmin', () => {
    it('retorna o anime mesmo quando published=false (sem filtro published)', async () => {
      prisma.anime.findUnique.mockResolvedValue({
        ...anime,
        published: false,
        aliases: [
          { locale: 'ptBR', title: 'Naruto PT', isPrimary: true },
          { locale: 'jaLatn', title: 'Naruto Romaji', isPrimary: false },
        ],
      });

      const result = await service.getAnimeForAdmin('naruto');

      expect(result.published).toBe(false);
      expect(result.aliases.map((a) => a.locale)).toEqual(['pt-BR', 'ja-Latn']);
      expect(prisma.anime.findUnique.mock.calls[0][0].include.episodes).toEqual(
        {
          select: {
            season: true,
            number: true,
            title: true,
            videoBroken: true,
            videoUrl: true,
            embedUrl: true,
          },
          orderBy: [{ season: 'asc' }, { number: 'asc' }],
        },
      );
      // A rota admin de leitura não pode filtrar published, senão o painel não reabre desabilitados.
      expect(prisma.anime.findUnique.mock.calls[0][0].where).toEqual({
        slug: 'naruto',
      });
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);

      await expect(
        service.getAnimeForAdmin('inexistente'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteAnime', () => {
    it('remove anime com sucesso', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.anime.delete.mockResolvedValue({});

      const result = await service.deleteAnime('naruto');

      expect(result).toEqual({ message: 'Anime removido.' });
      expect(prisma.anime.delete).toHaveBeenCalledWith({
        where: { slug: 'naruto' },
      });
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findUnique.mockResolvedValue(null);

      await expect(service.deleteAnime('inexistente')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('createEpisode', () => {
    it('cria episódio e notifica os assinantes', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.episode.create.mockResolvedValue({
        id: 'e1',
        number: 1,
        animeId: 'a1',
      });

      const result = await service.createEpisode('naruto', {
        number: 1,
      });

      expect(result).toEqual({ id: 'e1', number: 1, animeId: 'a1' });
      expect(prisma.episode.create).toHaveBeenCalledWith({
        data: { number: 1, season: 1, animeId: 'a1' },
      });
      expect(notificationService.notifyNewEpisode).toHaveBeenCalledWith(
        'a1',
        'Naruto',
        1,
        'naruto',
        'e1',
      );
    });

    it('resolve slug variante para o registro canônico com anilistId', async () => {
      prisma.anime.findMany.mockResolvedValue([
        {
          id: 'dup-no-anilist',
          slug: 'obra-exemplo-2',
          title: 'Obra Exemplo 2',
          anilistId: null,
          episodes: [{ id: 'e1' }, { id: 'e2' }],
        },
        {
          id: 'canonical-anilist',
          slug: 'obra-exemplo-2nd-season',
          title: 'Obra Exemplo 2nd Season',
          anilistId: 99901,
          episodes: [],
        },
      ]);
      prisma.episode.create.mockResolvedValue({
        id: 'e-new',
        number: 1,
        animeId: 'canonical-anilist',
      });

      await service.createEpisode('obra-exemplo-2', { number: 1 });

      expect(prisma.episode.create).toHaveBeenCalledWith({
        data: { number: 1, season: 1, animeId: 'canonical-anilist' },
      });
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findMany.mockResolvedValue([]);

      await expect(
        service.createEpisode('inexistente', { number: 1 } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateEpisode', () => {
    it('atualiza episódio com sucesso', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.episode.findUnique.mockResolvedValue({ id: 'e1', number: 2 });
      prisma.episode.update.mockResolvedValue({
        id: 'e1',
        videoUrl: 'https://cdn/x.mp4',
      });

      const result = await service.updateEpisode('naruto', 2, {
        videoUrl: 'https://cdn/x.mp4',
      });

      expect(result.videoUrl).toBe('https://cdn/x.mp4');
      expect(prisma.episode.findUnique).toHaveBeenCalledWith({
        where: {
          animeId_season_number: { animeId: 'a1', season: 1, number: 2 },
        },
      });
      expect(prisma.episode.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: expect.objectContaining({
          videoUrl: 'https://cdn/x.mp4',
          videoBroken: false,
          videoCheckedAt: expect.any(Date),
        }),
      });
    });

    it('ao salvar videoUrl/embedUrl republica anime, fecha jobs e limpa embedUrl/thumbnailUrl vazios', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.anime.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      prisma.watchtowerJob = {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      };
      prisma.episode.findUnique.mockResolvedValue({ id: 'e1', number: 2 });
      prisma.episode.update.mockResolvedValue({ id: 'e1' });

      await service.updateEpisode('naruto', 2, {
        videoUrl: 'https://cdn/fixed.mp4',
        embedUrl: '',
        thumbnailUrl: '',
      });

      expect(prisma.episode.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: expect.objectContaining({
          videoUrl: 'https://cdn/fixed.mp4',
          embedUrl: null,
          thumbnailUrl: null,
          videoBroken: false,
          videoCheckedAt: expect.any(Date),
        }),
      });
      expect(prisma.anime.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'a1', catalogUnpublished: true },
          data: expect.objectContaining({
            published: true,
            catalogUnpublished: false,
          }),
        }),
      );
      expect(prisma.watchtowerJob.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: { in: ['REPAIR_EPISODE', 'EXTRACT_EPISODE'] },
            dedupeKey: { in: ['repair:a1:1:2', 'extract:a1:1:2'] },
            status: { in: ['PENDING', 'DEAD'] },
          }),
          data: expect.objectContaining({ status: 'DONE' }),
        }),
      );
    });

    it('suporta temporada customizada', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.episode.findUnique.mockResolvedValue({ id: 'e1', number: 1 });
      prisma.episode.update.mockResolvedValue({});

      await service.updateEpisode('naruto', 1, {}, 2);

      expect(prisma.episode.findUnique).toHaveBeenCalledWith({
        where: {
          animeId_season_number: { animeId: 'a1', season: 2, number: 1 },
        },
      });
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findMany.mockResolvedValue([]);

      await expect(
        service.updateEpisode('inexistente', 1, {} as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lança NotFoundException quando o episódio não existe', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.episode.findUnique.mockResolvedValue(null);

      await expect(
        service.updateEpisode('naruto', 99, {} as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteEpisode', () => {
    it('remove episódio com sucesso', async () => {
      prisma.anime.findMany.mockResolvedValue([anime]);
      prisma.episode.findUnique.mockResolvedValue({ id: 'e1', number: 3 });
      prisma.episode.delete.mockResolvedValue({});

      const result = await service.deleteEpisode('naruto', 3);

      expect(result).toEqual({ message: 'Episódio removido.' });
      expect(prisma.episode.delete).toHaveBeenCalledWith({
        where: { id: 'e1' },
      });
    });

    it('lança NotFoundException quando o anime não existe', async () => {
      prisma.anime.findMany.mockResolvedValue([]);

      await expect(
        service.deleteEpisode('inexistente', 1),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lança NotFoundException quando o episódio não existe', async () => {
      prisma.anime.findUnique.mockResolvedValue(anime);
      prisma.episode.findUnique.mockResolvedValue(null);

      await expect(service.deleteEpisode('naruto', 99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('createGenre', () => {
    it('cria gênero com sucesso', async () => {
      prisma.genre.findUnique.mockResolvedValue(null);
      prisma.genre.create.mockResolvedValue({ slug: 'acao', name: 'Ação' });

      const result = await service.createGenre({
        slug: 'acao',
        name: 'Ação',
      });

      expect(result).toEqual({ slug: 'acao', name: 'Ação' });
      expect(prisma.genre.create).toHaveBeenCalledWith({
        data: { slug: 'acao', name: 'Ação' },
      });
    });

    it('lança ConflictException quando o gênero já existe', async () => {
      prisma.genre.findUnique.mockResolvedValue({ slug: 'acao' });

      await expect(
        service.createGenre({ slug: 'acao', name: 'Ação' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('importFromAniList', () => {
    const media: AniListMedia = {
      id: 123,
      title: {
        romaji: 'Sousou no Frieren',
        english: 'Frieren',
        native: '葬送のフリーレン',
      },
      description: '<script>alert(1)</script><p>Synopsis</p>',
      coverImage: {
        large: 'https://img.example/large.jpg',
        extraLarge: 'https://img.example/xl.jpg',
      },
      bannerImage: 'https://img.example/banner.jpg',
      averageScore: 88,
      status: 'FINISHED',
      genres: ['Action', 'Adventure', null],
      isAdult: false,
      season: 'FALL',
      seasonYear: 2023,
      format: 'TV',
      episodes: 28,
      startDate: { year: 2023, month: 9, day: 29 },
      endDate: { year: 2024, month: 3, day: 22 },
      studios: {
        nodes: [
          { name: 'Madhouse', isAnimationStudio: true },
          { name: 'Publisher', isAnimationStudio: false },
        ],
      },
      source: 'MANGA',
    };

    it('lança NotFoundException quando faltam anilistId e search', async () => {
      await expect(service.importFromAniList({} as any)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('importa por anilistId com sucesso', async () => {
      anilistService.fetchMedia.mockResolvedValue(media);
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.genre.upsert.mockResolvedValue({});
      prisma.anime.create.mockResolvedValue({
        id: 'a1',
        slug: 'sousou-no-frieren',
        anilistId: 123,
      });

      const result = await service.importFromAniList({
        anilistId: 123,
      });

      expect(anilistService.fetchMedia).toHaveBeenCalledWith(123);
      expect(result.anilistId).toBe(123);
      expect(result.anilistUrl).toBe('https://anilist.co/anime/123');
      const data = prisma.anime.create.mock.calls[0][0].data;
      expect(data.slug).toBe('sousou-no-frieren');
      expect(data.title).toBe('Sousou no Frieren');
      expect(data.synopsis).toBe('p Synopsis /p');
      expect(data.status).toBe('FINALIZADO');
      expect(data.format).toBe('TV');
      expect(data.season).toBe('FALL');
      expect(data.year).toBe(2023);
      expect(data.ageRating).toBe('A14');
      expect(data.episodeCount).toBe(28);
      expect(data.studios).toEqual(['Madhouse']);
      expect(data.genres).toEqual({
        connect: [{ slug: 'action' }, { slug: 'adventure' }],
      });
      expect(data.alternativeTitles).toEqual(['Frieren', '葬送のフリーレン']);
      expect(data.japaneseTitle).toBe('葬送のフリーレン');
      expect(data.aliases).toEqual({
        create: [
          {
            locale: 'en',
            title: 'Frieren',
            normalizedTitle: 'frieren',
            kind: 'MAIN',
            source: 'ANILIST',
            isPrimary: true,
          },
        ],
      });
      expect(data.source).toBe('MANGA');
      expect(data.published).toBe(true);
      expect(data.audio).toBe(AudioType.LEGENDADO);
      expect(data.releaseDate).toBe(new Date(2023, 8, 29).toISOString());
      expect(data.endDate).toBe(new Date(2024, 2, 22).toISOString());
    });

    it('importa por busca (searchMedia) quando não há anilistId', async () => {
      anilistService.searchMedia.mockResolvedValue(media);
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.genre.upsert.mockResolvedValue({});
      prisma.anime.create.mockResolvedValue({ id: 'a1' });

      await service.importFromAniList({ search: 'frieren' });

      expect(anilistService.searchMedia).toHaveBeenCalledWith('frieren');
    });

    it('gera slug único com sufixo quando o slug base já existe', async () => {
      anilistService.fetchMedia.mockResolvedValue(media);
      prisma.anime.findUnique
        .mockResolvedValueOnce({ id: 'x' })
        .mockResolvedValueOnce(null)
        .mockResolvedValue(null);
      prisma.genre.upsert.mockResolvedValue({});
      prisma.anime.create.mockResolvedValue({ id: 'a1' });

      await service.importFromAniList({ anilistId: 123 });

      expect(prisma.anime.create.mock.calls[0][0].data.slug).toBe(
        'sousou-no-frieren-2',
      );
    });

    it('não cria gêneros quando a mídia não tem genres', async () => {
      anilistService.fetchMedia.mockResolvedValue({
        ...media,
        genres: null,
        status: null,
        season: null,
        format: null,
        startDate: null,
        endDate: null,
      });
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.anime.create.mockResolvedValue({ id: 'a1' });

      await service.importFromAniList({ anilistId: 123 });

      expect(prisma.genre.upsert).not.toHaveBeenCalled();
      const data = prisma.anime.create.mock.calls[0][0].data;
      expect(data.genres).toBeUndefined();
      expect(data.status).toBe('LANCAMENTO');
      expect(data.format).toBeUndefined();
      expect(data.season).toBeUndefined();
      expect(data.releaseDate).toBeUndefined();
      expect(data.endDate).toBeUndefined();
    });

    it('lança NotFoundException quando a mídia não tem título', async () => {
      anilistService.fetchMedia.mockResolvedValue({
        id: 1,
        title: { romaji: null, english: null, native: null },
      });
      prisma.anime.findUnique.mockResolvedValue(null);

      await expect(
        service.importFromAniList({ anilistId: 1 } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('marca conteúdo adulto como A18', async () => {
      anilistService.fetchMedia.mockResolvedValue({
        ...media,
        title: { romaji: 'Heavy Series', english: null, native: null },
        isAdult: true,
      });
      prisma.anime.findUnique.mockResolvedValue(null);
      prisma.genre.upsert.mockResolvedValue({});
      prisma.anime.create.mockResolvedValue({ id: 'a1' });

      await service.importFromAniList({ anilistId: 123 });

      expect(prisma.anime.create.mock.calls[0][0].data.ageRating).toBe('A18');
    });
  });

  describe('listAnimesForAdmin', () => {
    it('lista sem busca usando paginação padrão', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      const result = await service.listAnimesForAdmin();

      expect(result.meta).toEqual({
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 0,
      });
      expect(prisma.anime.findMany.mock.calls[0][0].where).toEqual({});
    });

    it('aplica filtros issue em listAnimesForAdmin e anexa brokenEpisodes', async () => {
      prisma.$transaction.mockResolvedValue([
        [{ id: 'a1', title: 'Bleach' }],
        1,
      ]);
      prisma.episode = {
        ...(prisma.episode ?? {}),
        groupBy: jest.fn().mockResolvedValue([{ animeId: 'a1', _count: 3 }]),
      };

      for (const [issue, expectedWhere] of [
        ['broken_episodes', { episodes: { some: { videoBroken: true } } }],
        ['no_episodes', { episodes: { none: {} } }],
        ['catalog_unpublished', { catalogUnpublished: true }],
        ['no_anilist', { anilistId: null }],
      ] as const) {
        const res = await service.listAnimesForAdmin(1, 20, undefined, {
          counts: true,
          issue,
        });
        expect(prisma.anime.findMany).toHaveBeenLastCalledWith(
          expect.objectContaining({ where: expectedWhere }),
        );
        expect(res.data[0]).toMatchObject({ id: 'a1', brokenEpisodes: 3 });
      }
    });

    it('ordena a busca por relevância, com o título exato primeiro', async () => {
      const row = (title: string) => ({
        id: title,
        title,
        japaneseTitle: null,
        slug: title.toLowerCase().replace(/\s+/g, '-'),
        alternativeTitles: [],
      });
      prisma.anime.findMany.mockResolvedValue([
        row('Demon Slayer: Kimetsu no Yaiba Dublado 3'),
        row('Demon Slayer: Kimetsu no Yaiba'),
        row('Demon Slayer: Kimetsu no Yaiba 2'),
      ]);

      const result = await service.listAnimesForAdmin(
        1,
        10,
        'kimetsu no yaiba',
      );

      expect(result.data.map((a) => a.title)).toEqual([
        'Demon Slayer: Kimetsu no Yaiba',
        'Demon Slayer: Kimetsu no Yaiba 2',
        'Demon Slayer: Kimetsu no Yaiba Dublado 3',
      ]);
      expect(result.meta.total).toBe(3);
      // A busca não pagina por createdAt: lê uma janela e rankeia em JS.
      expect(prisma.anime.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 200,
          where: {
            OR: expect.arrayContaining([
              {
                title: {
                  contains: 'kimetsu no yaiba',
                  mode: 'insensitive',
                },
              },
              {
                japaneseTitle: {
                  contains: 'kimetsu no yaiba',
                  mode: 'insensitive',
                },
              },
              {
                slug: { contains: 'kimetsu no yaiba', mode: 'insensitive' },
              },
            ]),
          },
        }),
      );
    });

    it('normaliza acentos e aceita id do MAL na busca', async () => {
      prisma.anime.findMany.mockResolvedValue([]);

      await service.listAnimesForAdmin(1, 10, '51009');

      expect(prisma.anime.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: expect.arrayContaining([
              { malId: 51009 },
              { anilistId: 51009 },
            ]),
          },
        }),
      );
    });

    it('normaliza acentos da busca antes de consultar', async () => {
      prisma.anime.findMany.mockResolvedValue([]);

      await service.listAnimesForAdmin(1, 10, '  PokeOki  ');

      expect(prisma.anime.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: expect.arrayContaining([
              { title: { contains: 'pokeoki', mode: 'insensitive' } },
              { slug: { contains: 'pokeoki', mode: 'insensitive' } },
            ]),
          },
        }),
      );
    });

    it('omite genres e contagem quando counts é false', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      await service.listAnimesForAdmin(1, 10, undefined, { counts: false });

      expect(prisma.anime.findMany.mock.calls[0][0].include).toBeUndefined();
    });

    it('encontra aliases pt-BR acentuados tanto com acento quanto sem acento', async () => {
      prisma.$queryRaw = jest
        .fn()
        .mockResolvedValue([{ animeId: 'anime-kimetsu' }]);
      prisma.anime.findMany.mockResolvedValue([
        {
          id: 'anime-kimetsu',
          title: 'Kimetsu no Yaiba',
          japaneseTitle: '鬼滅の刃',
          slug: 'kimetsu-no-yaiba',
          alternativeTitles: [],
          aliases: [
            {
              locale: 'pt-BR',
              title: 'Caçador de Demônios',
              isPrimary: true,
            },
          ],
        },
      ]);

      const withAccents = await service.listAnimesForAdmin(
        1,
        10,
        'Caçador de Demônios',
      );
      expect(withAccents.data.map((a) => a.id)).toEqual(['anime-kimetsu']);
      expect(prisma.anime.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: expect.arrayContaining([
              {
                aliases: {
                  some: {
                    title: {
                      contains: 'Caçador de Demônios',
                      mode: 'insensitive',
                    },
                  },
                },
              },
              { id: { in: ['anime-kimetsu'] } },
            ]),
          },
        }),
      );

      const withoutAccents = await service.listAnimesForAdmin(
        1,
        10,
        'cacador de demonios',
      );
      expect(withoutAccents.data.map((a) => a.id)).toEqual(['anime-kimetsu']);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });
  });
});

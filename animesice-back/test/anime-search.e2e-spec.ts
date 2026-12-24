import request from 'supertest';
import { getHttpServer, getPrismaService } from './setup/e2e.setup';

/**
 * Busca fuzzy (e2e) — /anime?search=
 *
 * O typo "kagua" só encontra "Kaguya-sama: Love Is War" via word_similarity
 * (pg_trgm); a busca contains antiga não acharia (não é substring).
 *
 * REQUISITO: a migration 20260812120000_add_fuzzy_search precisa estar
 * aplicada no banco de e2e (migrate deploy — o CI usa isso; `db push` não
 * cria pg_trgm e o teste de typo cairia no fallback contains e falharia).
 */
describe('Anime search fuzzy (e2e)', () => {
  const slug = 'e2e-kaguya-sama';

  beforeAll(async () => {
    await getPrismaService().anime.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        title: 'Kaguya-sama: Love Is War',
        japaneseTitle: 'かぐや様は告らせたい',
        alternativeTitles: ['Kaguya-sama wa Kokurasetai'],
      },
    });
  });

  afterAll(async () => {
    await getPrismaService()
      .anime.delete({ where: { slug } })
      .catch(() => undefined);
  });

  it('typo "kagua" encontra o anime via fuzzy', async () => {
    const res = await request(getHttpServer())
      .get('/anime')
      .query({ search: 'kagua' })
      .expect(200);

    const slugs = res.body.data.map((a: { slug: string }) => a.slug);
    expect(slugs).toContain(slug);
  });

  it('busca exata "kaguya" continua funcionando (sem regressão do contains)', async () => {
    const res = await request(getHttpServer())
      .get('/anime')
      .query({ search: 'kaguya' })
      .expect(200);

    const slugs = res.body.data.map((a: { slug: string }) => a.slug);
    expect(slugs).toContain(slug);
  });

  it('busca sem relação não retorna o anime', async () => {
    const res = await request(getHttpServer())
      .get('/anime')
      .query({ search: 'zzzzz' })
      .expect(200);

    const slugs = res.body.data.map((a: { slug: string }) => a.slug);
    expect(slugs).not.toContain(slug);
  });

  it('modo shadow e primary emitem logs estruturados com fallback seguro para Postgres', async () => {
    const prevMode = process.env.CATALOG_SEARCH_MODE;
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    try {
      process.env.CATALOG_SEARCH_MODE = 'shadow';
      const shadowExact = await request(getHttpServer())
        .get('/anime')
        .query({ search: 'kaguya-sama', limit: 21 })
        .expect(200);
      expect(
        shadowExact.body.data.map((a: { slug: string }) => a.slug),
      ).toContain(slug);

      const shadowLog = infoSpy.mock.calls
        .map((call) => {
          try {
            return JSON.parse(String(call[0])) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .find((entry) => entry?.event === 'catalog_search.shadow');
      expect(shadowLog).toMatchObject({
        event: 'catalog_search.shadow',
        mode: 'shadow',
      });
      expect(typeof shadowLog?.pgLatencyMs).toBe('number');
      expect(typeof shadowLog?.nativeLatencyMs).toBe('number');

      // Mesmo quando o índice nativo diverge no typo, shadow preserva o Postgres.
      const shadowTypo = await request(getHttpServer())
        .get('/anime')
        .query({ search: 'kagua', limit: 22 })
        .expect(200);
      expect(
        shadowTypo.body.data.map((a: { slug: string }) => a.slug),
      ).toContain(slug);
      const typoShadowLog = infoSpy.mock.calls
        .map((call) => {
          try {
            return JSON.parse(String(call[0])) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .filter((entry) => entry?.event === 'catalog_search.shadow')
        .at(-1);
      expect(typoShadowLog).toMatchObject({
        event: 'catalog_search.shadow',
        mode: 'shadow',
        diverged: true,
      });

      process.env.CATALOG_SEARCH_MODE = 'primary';
      const primaryExact = await request(getHttpServer())
        .get('/anime')
        .query({ search: 'kaguya-sama', limit: 23 })
        .expect(200);
      expect(
        primaryExact.body.data.map((a: { slug: string }) => a.slug),
      ).toContain(slug);

      const primaryLog = infoSpy.mock.calls
        .map((call) => {
          try {
            return JSON.parse(String(call[0])) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .find((entry) => entry?.event === 'catalog_search.primary');
      expect(primaryLog).toMatchObject({
        event: 'catalog_search.primary',
        mode: 'primary',
      });
      expect(typeof primaryLog?.nativeLatencyMs).toBe('number');
    } finally {
      infoSpy.mockRestore();
      if (prevMode === undefined) delete process.env.CATALOG_SEARCH_MODE;
      else process.env.CATALOG_SEARCH_MODE = prevMode;
    }
  });
});

describe('Public catalog filtering (e2e)', () => {
  it('lists published anime with no age rating and excludes adult entries', async () => {
    const prisma = getPrismaService();
    const slugs = ['e2e-unrated-public', 'e2e-adult-rated'] as const;
    try {
      await prisma.anime.createMany({
        data: [
          { slug: slugs[0], title: 'Unrated Public', ageRating: null },
          { slug: slugs[1], title: 'Adult Rated', ageRating: 'A18' },
        ],
      });
      const { body } = await request(getHttpServer()).get('/anime').expect(200);
      const visible = body.data.map((anime: { slug: string }) => anime.slug);
      expect(visible).toContain(slugs[0]);
      expect(visible).not.toContain(slugs[1]);
    } finally {
      await prisma.anime.deleteMany({ where: { slug: { in: [...slugs] } } });
    }
  });

  it('ranks only published episodes when selecting trending anime', async () => {
    const prisma = getPrismaService();
    const slugs = ['e2e-trending-draft', 'e2e-trending-public'] as const;
    try {
      const [draft, published] = await Promise.all([
        prisma.anime.create({
          data: {
            slug: slugs[0],
            title: 'Unpublished Anime',
            published: false,
          },
        }),
        prisma.anime.create({
          data: { slug: slugs[1], title: 'Published Anime' },
        }),
      ]);
      await prisma.episode.createMany({
        data: [
          {
            animeId: draft.id,
            number: 1,
            views: 1000,
            dateModified: new Date(),
          },
          {
            animeId: published.id,
            number: 1,
            views: 20,
            dateModified: new Date(),
          },
        ],
      });
      const { body } = await request(getHttpServer())
        .get('/anime/trending')
        .query({ limit: 1 })
        .expect(200);
      expect(body).toEqual([expect.objectContaining({ slug: slugs[1] })]);
    } finally {
      await prisma.anime.deleteMany({ where: { slug: { in: [...slugs] } } });
    }
  });
});

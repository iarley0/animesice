import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';

describe('Sprint 5A: Import, Calendar, Random Filters (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let authHeader: string;
  let userId: string;
  let animeAId: string;
  let animeBId: string;
  const suffix = `s5a-${Date.now()}`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);

    const user = await prisma.user.create({
      data: {
        email: `${suffix}@test.local`,
        password: 'hashed-password-placeholder',
        userName: `u_${suffix}`.slice(0, 20),
        isVerified: true,
        timezone: 'America/Sao_Paulo',
      },
    });
    userId = user.id;
    const sessionFamily = randomUUID();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: `rt-${suffix}`,
        family: sessionFamily,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    const token = jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      sid: sessionFamily,
    });
    authHeader = `Bearer ${token}`;

    const genre = await prisma.genre.upsert({
      where: { slug: `scifi-${suffix}` },
      update: {},
      create: { slug: `scifi-${suffix}`, name: 'Sci-Fi' },
    });

    const animeA = await prisma.anime.create({
      data: {
        slug: `steins-gate-${suffix}`,
        title: 'Steins;Gate',
        published: true,
        episodeCount: 24,
        themes: ['time-travel', 'thriller'],
        genres: { connect: [{ id: genre.id }] },
      },
    });
    animeAId = animeA.id;

    const animeB = await prisma.anime.create({
      data: {
        slug: `other-show-${suffix}`,
        title: 'Other Show',
        published: true,
        episodeCount: 12,
        themes: ['slice-of-life'],
      },
    });
    animeBId = animeB.id;

    await prisma.animeSchedule.create({
      data: {
        animeId: animeAId,
        dayOfWeek: 0,
        time: '22:00',
      },
    });
  });

  afterAll(async () => {
    await prisma.animeSchedule.deleteMany({
      where: { animeId: { in: [animeAId, animeBId] } },
    });
    await prisma.favorite.deleteMany({ where: { userId } });
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await prisma.anime.deleteMany({
      where: { id: { in: [animeAId, animeBId] } },
    });
    await prisma.genre.deleteMany({ where: { slug: `scifi-${suffix}` } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await app.close();
  });

  it('POST /api/import/upload imports partial/invalid MAL XML without AnimeSource writes', async () => {
    const sourcesBefore = await prisma.animeSource.count();
    const xml = `
      <myanimelist>
        <anime><series_animedb_id>999111</series_animedb_id><series_title>Steins Gate</series_title></anime>
        <anime><series_animedb_id>abc</series_animedb_id><series_title>Malformed ID</series_title></anime>
        <anime><series_animedb_id>888777</series_animedb_id><series_title>Unknown Show</series_title></anime>
      </myanimelist>
    `;

    const res = await request(app.getHttpServer())
      .post('/api/import/upload')
      .set('Authorization', authHeader)
      .field('source', 'mal')
      .field('destination', 'favorites')
      .attach('file', Buffer.from(xml, 'utf8'), 'list.xml')
      .expect(200);

    expect(res.body.imported).toBe(1);
    expect(res.body.invalid).toBe(1);
    expect(res.body.notFound).toBe(1);

    const sourcesAfter = await prisma.animeSource.count();
    expect(sourcesAfter).toBe(sourcesBefore);

    const fav = await prisma.favorite.findUnique({
      where: { userId_animeId: { userId, animeId: animeAId } },
    });
    expect(fav).not.toBeNull();
  });

  it('PATCH /api/me validates timezone (valid/invalid/null) and GET /api/calendar/me groups in user TZ', async () => {
    await request(app.getHttpServer())
      .patch('/api/me')
      .set('Authorization', authHeader)
      .send({ timezone: 'Mars/Olympus' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/me')
      .set('Authorization', authHeader)
      .send({ timezone: null })
      .expect(400);

    const patched = await request(app.getHttpServer())
      .patch('/api/me')
      .set('Authorization', authHeader)
      .send({ timezone: 'Asia/Tokyo' })
      .expect(200);
    expect(patched.body.timezone).toBe('Asia/Tokyo');

    const cal = await request(app.getHttpServer())
      .get('/api/calendar/me')
      .set('Authorization', authHeader)
      .expect(200);
    expect(cal.body.timezone).toBe('Asia/Tokyo');
    expect(cal.body.total).toBe(1);
    // Sunday 22:00 BRT shifts to Monday 10:00 JST
    expect(cal.body.days[1]).toHaveLength(1);
    expect(cal.body.days[1][0].animeId).toBe(animeAId);
    expect(cal.body.days[1][0].time).toBe('10:00');
  });

  it('GET /api/anime/random enforces auth on listMode and composes filters + excludeIds', async () => {
    await request(app.getHttpServer())
      .get('/api/anime/random?listMode=favorites')
      .expect(401);

    const favRandom = await request(app.getHttpServer())
      .get(
        `/api/anime/random?listMode=favorites&genre=scifi-${suffix}&mood=thriller&minEpisodes=20&maxEpisodes=30`,
      )
      .set('Authorization', authHeader)
      .expect(200);
    expect(favRandom.body.id).toBe(animeAId);

    const excluded = await request(app.getHttpServer())
      .get(`/api/anime/random?listMode=favorites&excludeIds=${animeAId}`)
      .set('Authorization', authHeader)
      .expect(200);
    expect(excluded.body).toEqual({});
  });
});

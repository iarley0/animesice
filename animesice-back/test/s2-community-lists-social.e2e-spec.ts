import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';
import { ThrottlerBehindProxyGuard } from '@/common/guards/throttler-behind-proxy.guard';
import { HttpExceptionFilter } from '@/common/filters/http-exception.filter';

describe('S2 CommunityList & Social Profile (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let configService: ConfigService;
  let ownerId: string;
  let visitorId: string;
  let ownerToken: string;
  let visitorToken: string;
  let animeIds: string[] = [];
  let listSlug: string;
  const suffix = Date.now().toString(36);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerBehindProxyGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
    configService = app.get(ConfigService);

    const owner = await prisma.user.create({
      data: {
        email: `s2-owner-${suffix}@example.com`,
        password: 'hash',
        name: 'S2 Owner',
        userName: `s2owner${suffix}`,
        isVerified: true,
      },
    });
    const visitor = await prisma.user.create({
      data: {
        email: `s2-visitor-${suffix}@example.com`,
        password: 'hash',
        name: 'S2 Visitor',
        userName: `s2visitor${suffix}`,
        isVerified: true,
      },
    });
    ownerId = owner.id;
    visitorId = visitor.id;
    const issueAccessToken = async (user: {
      id: string;
      email: string;
      role: string;
    }) => {
      const sid = randomUUID();
      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          family: sid,
          token: `e2e-refresh-${sid}`,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      });
      return jwtService.signAsync(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          sid,
          jti: randomUUID(),
        },
        {
          secret: configService.get<string>('JWT_ACCESS_SECRET'),
          expiresIn: '15m',
        },
      );
    };
    ownerToken = await issueAccessToken(owner);
    visitorToken = await issueAccessToken(visitor);

    const createdAnimes = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        prisma.anime.create({
          data: {
            slug: `s2-anime-${suffix}-${i}`,
            title: `S2 Anime ${i}`,
            coverImage: `https://cdn.example.com/s2-${i}.jpg`,
            published: true,
          },
        }),
      ),
    );
    animeIds = createdAnimes.map((a) => a.id);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.anime.deleteMany({ where: { id: { in: animeIds } } });
      await prisma.user.deleteMany({
        where: { id: { in: [ownerId, visitorId] } },
      });
    }
    await app?.close();
  });

  it('creates a list, discovers by author/tag/sort, and returns up to 4 mosaicCovers', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/community-lists')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: `Lista S2 ${suffix}`,
        description: 'Melhores animes de acao',
        tags: ['acao', 'favoritos'],
        isPublic: true,
      })
      .expect(201);

    listSlug = createRes.body.slug as string;

    for (const animeId of animeIds) {
      await request(app.getHttpServer())
        .post(`/api/community-lists/${listSlug}/items`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ animeId })
        .expect(201);
    }

    const discover = await request(app.getHttpServer())
      .get('/api/community-lists')
      .query({
        q: suffix,
        tag: 'acao',
        author: `s2owner${suffix}`,
        sort: 'populares',
      })
      .expect(200);

    expect(discover.body.data).toHaveLength(1);
    expect(discover.body.data[0].mosaicCovers).toHaveLength(4);
  });

  it('handles idempotent like/unlike and save/unsave with consistent counters', async () => {
    const like1 = await request(app.getHttpServer())
      .put(`/api/community-lists/${listSlug}/like`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    const like2 = await request(app.getHttpServer())
      .put(`/api/community-lists/${listSlug}/like`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(like1.body).toEqual({ liked: true, likesCount: 1 });
    expect(like2.body).toEqual({ liked: true, likesCount: 1 });

    const unlike1 = await request(app.getHttpServer())
      .delete(`/api/community-lists/${listSlug}/like`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    const unlike2 = await request(app.getHttpServer())
      .delete(`/api/community-lists/${listSlug}/like`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(unlike1.body).toEqual({ liked: false, likesCount: 0 });
    expect(unlike2.body).toEqual({ liked: false, likesCount: 0 });

    const save1 = await request(app.getHttpServer())
      .put(`/api/community-lists/${listSlug}/save`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    const save2 = await request(app.getHttpServer())
      .put(`/api/community-lists/${listSlug}/save`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(save1.body).toEqual({ saved: true, savesCount: 1 });
    expect(save2.body).toEqual({ saved: true, savesCount: 1 });

    const unsave = await request(app.getHttpServer())
      .delete(`/api/community-lists/${listSlug}/save`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(unsave.body).toEqual({ saved: false, savesCount: 0 });
  });

  it('enforces owner permission and valid contiguous reorder returning mosaicCovers', async () => {
    const detail = await request(app.getHttpServer())
      .get(`/api/community-lists/${listSlug}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const itemIds = (detail.body.items as Array<{ id: string }>).map(
      (i) => i.id,
    );

    await request(app.getHttpServer())
      .post(`/api/community-lists/${listSlug}/reorder`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({ itemIds })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/community-lists/${listSlug}/reorder`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ itemIds: [itemIds[0]] })
      .expect(400);

    const reversed = [...itemIds].reverse();
    const reordered = await request(app.getHttpServer())
      .post(`/api/community-lists/${listSlug}/reorder`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ itemIds: reversed })
      .expect(201);

    expect(
      (reordered.body.items as Array<{ id: string; order: number }>).map(
        (i) => i.order,
      ),
    ).toEqual([0, 1, 2, 3, 4]);
    expect(reordered.body.mosaicCovers).toHaveLength(4);
  });

  it('lists followers/following with isFollowing and enforces Discord privacy', async () => {
    await request(app.getHttpServer())
      .post(`/api/social/follow/${ownerId}`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(201);

    const followers = await request(app.getHttpServer())
      .get(`/api/social/followers/${ownerId}`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(followers.body.data).toHaveLength(1);
    expect(followers.body.data[0].id).toBe(visitorId);

    const following = await request(app.getHttpServer())
      .get(`/api/social/following/${visitorId}`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .expect(200);
    expect(following.body.data[0].isFollowing).toBe(true);

    await request(app.getHttpServer())
      .patch('/api/me')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ discordUsername: '  @S2_Discord.User  ' })
      .expect(200);

    const hidden = await request(app.getHttpServer())
      .get(`/api/users/s2owner${suffix}`)
      .expect(200);
    expect(hidden.body).not.toHaveProperty('discordUsername');

    await request(app.getHttpServer())
      .patch('/api/settings/privacy')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ showDiscord: true })
      .expect(200);

    const visible = await request(app.getHttpServer())
      .get(`/api/users/s2owner${suffix}`)
      .expect(200);
    expect(visible.body.discordUsername).toBe('s2_discord.user');

    await request(app.getHttpServer())
      .patch('/api/me')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ discordUsername: 'invalid handle!!' })
      .expect(400);
  });
});

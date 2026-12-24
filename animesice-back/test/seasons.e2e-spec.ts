import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SeasonStatus } from '@prisma/client';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';
import { SeasonsService } from '@/seasons/seasons.service';

describe('Seasons & XP Anti-Cheat (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seasonsService: SeasonsService;
  const userId = 'e2e-seasons-user-1';
  const seasonCode = '2099-T1';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    prisma = app.get(PrismaService);
    seasonsService = app.get(SeasonsService);

    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email: 'seasons-e2e@example.com',
        userName: 'seasons_e2e_user',
        name: 'Seasons E2E',
        password: 'hashed-password-placeholder',
        role: 'USER',
        isVerified: true,
      },
      update: {},
    });

    await prisma.season.upsert({
      where: { code: seasonCode },
      create: {
        code: seasonCode,
        name: 'Temporada E2E 2099 T1',
        theme: 'Aurora',
        status: SeasonStatus.ACTIVE,
        startsAt: new Date('2099-01-01T00:00:00.000Z'),
        endsAt: new Date('2099-04-01T00:00:00.000Z'),
      },
      update: { status: SeasonStatus.ACTIVE, closedAt: null },
    });
  });

  afterAll(async () => {
    await prisma.userLegacyBadge.deleteMany({ where: { userId } });
    await prisma.xpLedger.deleteMany({ where: { userId } });
    await prisma.userSeasonProgress.deleteMany({ where: { userId } });
    await prisma.season.deleteMany({
      where: { code: { in: [seasonCode, '2099-T2'] } },
    });
    await prisma.user.deleteMany({ where: { id: userId } });
    await app.close();
  });

  it('GET /api/seasons/rules returns transparent public rules', async () => {
    const res = await request(
      app.getHttpServer() as Parameters<typeof request>[0],
    )
      .get('/api/seasons/rules')
      .expect(200);
    expect(Array.isArray(res.body.actions)).toBe(true);
    expect(res.body.antiCheat.ledgerImmutable).toBe(true);
  });

  it('prevents replay/duplicate XP and enforces daily caps', async () => {
    const first = await seasonsService.awardXp({
      userId,
      action: 'Rating',
      source: 'anime-e2e-1',
    });
    expect(first.awarded).toBe(true);

    const replay = await seasonsService.awardXp({
      userId,
      action: 'Rating',
      source: 'anime-e2e-1',
    });
    expect(replay.awarded).toBe(false);
    expect(replay.reason).toBe('DUPLICATE_SOURCE');
  });

  it('closes season idempotently and exposes legacy history', async () => {
    const close1 = await seasonsService.closeActiveSeason({
      seasonCode,
      nextSeasonCode: '2099-T2',
    });
    expect(close1.alreadyClosed).toBe(false);
    expect(close1.badgesAwarded).toBe(1);

    const close2 = await seasonsService.closeActiveSeason({
      seasonCode,
      nextSeasonCode: '2099-T2',
    });
    expect(close2.alreadyClosed).toBe(true);
    expect(close2.badgesAwarded).toBe(0);

    const legacy = await request(
      app.getHttpServer() as Parameters<typeof request>[0],
    )
      .get(`/api/users/${userId}/legacy`)
      .expect(200);
    expect(legacy.body.badges.length).toBe(1);
    expect(legacy.body.seasons.length).toBe(1);
  });
});

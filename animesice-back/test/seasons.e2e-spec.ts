import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SeasonStatus } from '@prisma/client';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';
import { SeasonsService } from '@/seasons/seasons.service';
import { RatingService } from '@/rating/rating.service';
import { CommunityService } from '@/community/community.service';
import { CommunityListsService } from '@/community-lists/community-lists.service';

describe('Seasons & XP Anti-Cheat (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seasonsService: SeasonsService;
  let ratingService: RatingService;
  let communityService: CommunityService;
  let communityListsService: CommunityListsService;
  const userId = 'e2e-seasons-user-1';
  const otherUserId = 'e2e-seasons-user-2';
  const animeId = 'e2e-seasons-anime-1';
  const animeSlug = 'e2e-seasons-anime-slug';
  const requestId = 'e2e-seasons-request-1';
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
    ratingService = app.get(RatingService);
    communityService = app.get(CommunityService);
    communityListsService = app.get(CommunityListsService);

    for (const [id, email, userName] of [
      [userId, 'seasons-e2e@example.com', 'seasons_e2e_user'],
      [otherUserId, 'seasons-e2e-2@example.com', 'seasons_e2e_user_2'],
    ] as const) {
      await prisma.user.upsert({
        where: { id },
        create: {
          id,
          email,
          userName,
          name: userName,
          password: 'hashed-password-placeholder',
          role: 'USER',
          isVerified: true,
        },
        update: {},
      });
    }

    await prisma.anime.upsert({
      where: { id: animeId },
      create: {
        id: animeId,
        slug: animeSlug,
        title: 'Seasons E2E Anime',
        synopsis: 'Test anime for XP anti-cheat E2E',
      },
      update: {},
    });

    await prisma.animeRequest.upsert({
      where: { id: requestId },
      create: {
        id: requestId,
        userId: otherUserId,
        title: 'Seasons E2E Request',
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
    await prisma.communityListLike.deleteMany({
      where: { userId: { in: [userId, otherUserId] } },
    });
    await prisma.communityList.deleteMany({
      where: { ownerId: { in: [userId, otherUserId] } },
    });
    await prisma.animeRequestVote.deleteMany({
      where: { requestId },
    });
    await prisma.animeRequest.deleteMany({ where: { id: requestId } });
    await prisma.rating.deleteMany({ where: { animeId } });
    await prisma.anime.deleteMany({ where: { id: animeId } });
    await prisma.userLegacyBadge.deleteMany({
      where: { userId: { in: [userId, otherUserId] } },
    });
    await prisma.xpLedger.deleteMany({
      where: { userId: { in: [userId, otherUserId] } },
    });
    await prisma.userSeasonProgress.deleteMany({
      where: { userId: { in: [userId, otherUserId] } },
    });
    await prisma.season.deleteMany({
      where: { code: { in: [seasonCode, '2099-T2'] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherUserId] } },
    });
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

  it('prevents replay/duplicate XP via RatingService delete/recreate', async () => {
    await ratingService.rate(userId, animeSlug, { score: 8 });
    await ratingService.remove(userId, animeSlug);
    await ratingService.rate(userId, animeSlug, { score: 9 });

    const ledgerEntries = await prisma.xpLedger.findMany({
      where: { userId, action: 'Rating', source: animeId },
    });
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0]?.points).toBe(5);
  });

  it('prevents duplicate/toggle vote XP farming and self-vote XP', async () => {
    // Vote on other user's request -> awards once
    await communityService.voteRequest(requestId, userId);
    // Toggle off and back on -> must not award again
    await communityService.voteRequest(requestId, userId);
    await communityService.voteRequest(requestId, userId);

    const voteEntries = await prisma.xpLedger.findMany({
      where: { userId, action: 'AnimeRequestVote', source: requestId },
    });
    expect(voteEntries).toHaveLength(1);
    expect(voteEntries[0]?.points).toBe(2);

    // Self-vote must not award XP
    await communityService.voteRequest(requestId, otherUserId);
    const selfEntries = await prisma.xpLedger.findMany({
      where: {
        userId: otherUserId,
        action: 'AnimeRequestVote',
        source: requestId,
      },
    });
    expect(selfEntries).toHaveLength(0);
  });

  it('awards XP once for CommunityList creation and unique received likes', async () => {
    const list1 = await communityListsService.create(userId, {
      title: 'Lista E2E Temporada',
      isPublic: true,
    });
    // Delete & recreate with same title -> must not farm XP
    await communityListsService.remove(userId, list1.slug);
    const list2 = await communityListsService.create(userId, {
      title: 'Lista E2E Temporada',
      isPublic: true,
    });

    const listEntries = await prisma.xpLedger.findMany({
      where: {
        userId,
        action: 'CommunityList',
        source: 'lista e2e temporada',
      },
    });
    expect(listEntries).toHaveLength(1);

    // Self-like must not award XP
    await communityListsService.toggleLike(userId, list2.slug);
    const selfLikeEntries = await prisma.xpLedger.findMany({
      where: {
        userId,
        action: 'CommunityListLike',
        source: `${list2.id}:${userId}`,
      },
    });
    expect(selfLikeEntries).toHaveLength(0);

    // Like from another user awards owner once; toggle off/on must not farm
    await communityListsService.toggleLike(otherUserId, list2.slug);
    await communityListsService.toggleLike(otherUserId, list2.slug);
    await communityListsService.toggleLike(otherUserId, list2.slug);
    const likeEntries = await prisma.xpLedger.findMany({
      where: {
        userId,
        action: 'CommunityListLike',
        source: `${list2.id}:${otherUserId}`,
      },
    });
    expect(likeEntries).toHaveLength(1);
    expect(likeEntries[0]?.points).toBe(3);
  });

  it('awards XP once when an anime request is approved/completed', async () => {
    await communityService.adminUpdateRequestStatus(requestId, 'COMPLETED');
    await communityService.adminUpdateRequestStatus(requestId, 'RESOLVED');

    const approvedEntries = await prisma.xpLedger.findMany({
      where: {
        userId: otherUserId,
        action: 'AnimeRequestApproved',
        source: requestId,
      },
    });
    expect(approvedEntries).toHaveLength(1);
    expect(approvedEntries[0]?.points).toBe(15);
  });

  it('closes season idempotently and exposes legacy history', async () => {
    const close1 = await seasonsService.closeActiveSeason({
      seasonCode,
      nextSeasonCode: '2099-T2',
    });
    expect(close1.alreadyClosed).toBe(false);
    expect(close1.badgesAwarded).toBe(2);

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

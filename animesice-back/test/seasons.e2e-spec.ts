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
import { RoomService } from '@/room/room.service';

describe('Seasons & XP Anti-Cheat (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seasonsService: SeasonsService;
  let ratingService: RatingService;
  let communityService: CommunityService;
  let communityListsService: CommunityListsService;
  let roomService: RoomService;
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
    roomService = app.get(RoomService);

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
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherUserId] } },
    });
    await prisma.season.deleteMany({
      where: { code: { in: [seasonCode, '2099-T2'] } },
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

  it('awards Watch2Gether XP only on host endRoom after >=10 minutes, never on deleteRoom', async () => {
    const shortRoom = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-short',
        animeSlug,
        episodeNumber: 1,
        status: 'LIVE',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 5 * 60 * 1000),
        startedAt: new Date(Date.now() - 5 * 60 * 1000),
      },
    });
    await prisma.roomVisit.create({
      data: { roomId: shortRoom.id, userId },
    });
    // Non-host endRoom must fail without awarding XP
    await expect(
      roomService.endRoom(otherUserId, shortRoom.slug),
    ).rejects.toThrow();
    // Host endRoom <10m must not award XP
    await roomService.endRoom(userId, shortRoom.slug);
    const shortEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: shortRoom.id },
    });
    expect(shortEntries).toHaveLength(0);
    await prisma.room.delete({ where: { id: shortRoom.id } });

    // deleteRoom on >=10m unstarted/scheduled room must NEVER award XP
    const deletedRoom = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-deleted',
        animeSlug,
        episodeNumber: 1,
        status: 'SCHEDULED',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 15 * 60 * 1000),
      },
    });
    await prisma.roomVisit.create({
      data: { roomId: deletedRoom.id, userId },
    });
    await roomService.deleteRoom(userId, deletedRoom.id);
    const deletedEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: deletedRoom.id },
    });
    expect(deletedEntries).toHaveLength(0);

    const longRoom = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-long',
        animeSlug,
        episodeNumber: 1,
        status: 'LIVE',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 12 * 60 * 1000),
        startedAt: new Date(Date.now() - 12 * 60 * 1000),
      },
    });
    await prisma.roomVisit.createMany({
      data: [
        { roomId: longRoom.id, userId },
        { roomId: longRoom.id, userId: otherUserId },
      ],
    });
    await roomService.endRoom(userId, longRoom.slug);
    const longEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: longRoom.id },
    });
    expect(longEntries).toHaveLength(2);

    // Replay endRoom must not duplicate XP
    await roomService.endRoom(userId, longRoom.slug);
    const afterReplay = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: longRoom.id },
    });
    expect(afterReplay).toHaveLength(2);
    await prisma.room.delete({ where: { id: longRoom.id } });

    // Scheduled room created >15m ago, started now, ended immediately -> NO award
    const scheduledOld = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-sched-old',
        animeSlug,
        episodeNumber: 1,
        status: 'SCHEDULED',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });
    await prisma.roomVisit.create({
      data: { roomId: scheduledOld.id, userId },
    });
    await roomService.startRoom(userId, scheduledOld.slug);
    await roomService.endRoom(userId, scheduledOld.slug);
    const schedOldEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: scheduledOld.id },
    });
    expect(schedOldEntries).toHaveLength(0);
    await prisma.room.delete({ where: { id: scheduledOld.id } });

    // updateSchedule(startNow) sets startedAt and immediate endRoom -> NO award
    const schedStartNow = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-startnow',
        animeSlug,
        episodeNumber: 1,
        status: 'SCHEDULED',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });
    await prisma.roomVisit.create({
      data: { roomId: schedStartNow.id, userId },
    });
    await roomService.updateSchedule(userId, schedStartNow.slug, {
      startNow: true,
    });
    const afterStartNow = await prisma.room.findUniqueOrThrow({
      where: { id: schedStartNow.id },
      select: { startedAt: true },
    });
    expect(afterStartNow.startedAt).not.toBeNull();
    await roomService.endRoom(userId, schedStartNow.slug);
    const startNowEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: schedStartNow.id },
    });
    expect(startNowEntries).toHaveLength(0);
    await prisma.room.delete({ where: { id: schedStartNow.id } });

    // promoteDueScheduledRooms sets startedAt and immediate endRoom -> NO award
    const schedDue = await prisma.room.create({
      data: {
        slug: 'e2e-w2g-promote',
        animeSlug,
        episodeNumber: 1,
        status: 'SCHEDULED',
        scheduledAt: new Date(Date.now() - 60 * 1000),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        creatorId: userId,
        hostId: userId,
        createdAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });
    await prisma.roomVisit.create({
      data: { roomId: schedDue.id, userId },
    });
    await roomService.promoteDueScheduledRooms();
    const afterPromote = await prisma.room.findUniqueOrThrow({
      where: { id: schedDue.id },
      select: { startedAt: true },
    });
    expect(afterPromote.startedAt).not.toBeNull();
    await roomService.endRoom(userId, schedDue.slug);
    const promoteEntries = await prisma.xpLedger.findMany({
      where: { action: 'Watch2GetherSession', source: schedDue.id },
    });
    expect(promoteEntries).toHaveLength(0);
    await prisma.room.delete({ where: { id: schedDue.id } });
  });

  it('enforces XpLedger immutability trigger at DB level', async () => {
    const entry = await prisma.xpLedger.findFirstOrThrow({
      where: { userId, action: 'Rating', source: animeId },
    });
    await expect(
      prisma.xpLedger.update({
        where: { id: entry.id },
        data: { points: 999 },
      }),
    ).rejects.toThrow(/immutable/i);
    await expect(
      prisma.xpLedger.delete({ where: { id: entry.id } }),
    ).rejects.toThrow(/immutable/i);
  });

  it('enforces auth and privacy on legacy and admin endpoints', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    await request(server).get('/api/seasons/me/legacy').expect(401);
    await request(server).post('/api/admin/seasons/close').expect(401);

    await prisma.privacySettings.upsert({
      where: { userId },
      create: { userId, profilePublic: false },
      update: { profilePublic: false },
    });
    await request(server).get(`/api/users/${userId}/legacy`).expect(404);
    await prisma.privacySettings.update({
      where: { userId },
      data: { profilePublic: true },
    });
  });

  it('awards XP once when a private CommunityList becomes public', async () => {
    const priv = await communityListsService.create(userId, {
      title: 'Lista Privada E2E',
      isPublic: false,
    });
    const before = await prisma.xpLedger.findMany({
      where: {
        userId,
        action: 'CommunityList',
        source: 'lista privada e2e',
      },
    });
    expect(before).toHaveLength(0);

    await communityListsService.update(userId, priv.slug, { isPublic: true });
    const after = await prisma.xpLedger.findMany({
      where: {
        userId,
        action: 'CommunityList',
        source: 'lista privada e2e',
      },
    });
    expect(after).toHaveLength(1);
  });

  it('GET /api/seasons/active returns active season highlight', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const res = await request(server).get('/api/seasons/active').expect(200);
    expect(res.body.season).toBeDefined();
    expect(res.body.progress).toBeNull();
  });

  it('serializes parallel awardXp calls so progress matches SUM(XpLedger.points)', async () => {
    const calls = Array.from({ length: 12 }, (_, idx) =>
      seasonsService.awardXp({
        userId,
        action: 'Rating',
        source: `parallel-anime-${idx}`,
      }),
    );
    await Promise.all(calls);

    const agg = await prisma.xpLedger.aggregate({
      where: { userId, season: { code: seasonCode } },
      _sum: { points: true },
      _count: { _all: true },
    });
    const progress = await prisma.userSeasonProgress.findFirstOrThrow({
      where: { userId, season: { code: seasonCode } },
    });
    expect(progress.xp).toBe(agg._sum.points);
    expect(progress.actionsCount).toBe(agg._count._all);

    const ratingCount = await prisma.xpLedger.count({
      where: { userId, action: 'Rating' },
    });
    expect(ratingCount).toBeLessThanOrEqual(10); // dailyActionCap
  });

  it('allows parent User deletion cascade while blocking direct XpLedger deletes', async () => {
    const tempUserId = 'e2e-seasons-delete-user';
    await prisma.user.create({
      data: {
        id: tempUserId,
        email: 'seasons-delete-e2e@example.com',
        userName: 'seasons_delete_e2e',
        name: 'Delete E2E',
        password: 'hashed-password-placeholder',
        role: 'USER',
        isVerified: true,
      },
    });
    const awarded = await seasonsService.awardXp({
      userId: tempUserId,
      action: 'Rating',
      source: 'delete-user-anime',
    });
    expect(awarded.awarded).toBe(true);

    // Direct delete MUST fail
    await expect(
      prisma.xpLedger.delete({ where: { id: awarded.ledgerId } }),
    ).rejects.toThrow(/immutable/i);

    // Deleting the parent User MUST cascade cleanly with trigger enabled
    await prisma.user.delete({ where: { id: tempUserId } });
    const remaining = await prisma.xpLedger.count({
      where: { userId: tempUserId },
    });
    expect(remaining).toBe(0);
  });

  it('closes season idempotently under concurrent calls and exposes legacy history', async () => {
    const [close1, close2] = await Promise.all([
      seasonsService.closeActiveSeason({
        seasonCode,
        nextSeasonCode: '2099-T2',
      }),
      seasonsService.closeActiveSeason({
        seasonCode,
        nextSeasonCode: '2099-T2',
      }),
    ]);
    const results = [close1, close2];
    expect(results.filter((r) => !r.alreadyClosed)).toHaveLength(1);
    expect(results.filter((r) => r.alreadyClosed)).toHaveLength(1);

    const legacy = await request(
      app.getHttpServer() as Parameters<typeof request>[0],
    )
      .get(`/api/users/${userId}/legacy`)
      .expect(200);
    expect(legacy.body.badges.length).toBe(1);
    expect(legacy.body.seasons.length).toBe(1);
  });
});

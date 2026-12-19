import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  createTestUser,
  getPrismaService,
  getApp,
  getHttpServer,
} from '@test/setup/e2e.setup';
import { AuthService } from '@/auth/auth.service';
import { CommunityListsService } from '@/community-lists/community-lists.service';
import { CommunityService } from '@/community/community.service';
import { AnimeService } from '@/anime/anime.service';
import { NotificationService } from '@/notification/notification.service';

it('enforces privacy, deduplicates XP under contention and preserves previous seasons', async () => {
  const db = getPrismaService();
  const user = await createTestUser('lists@example.test');
  const service = getApp().get(CommunityListsService);
  const list = await service.create(user.id, {
    title: 'Neve',
    isPublic: false,
  });
  await expect(service.getBySlug(list.slug)).rejects.toThrow(
    'Lista não encontrada',
  );
  expect(await service.getBySlug(list.slug, user.id)).toHaveProperty(
    'canEdit',
    true,
  );
  await service.update(user.id, list.slug, { isPublic: true });
  await service.getBySlug(list.slug, undefined, 'manual', 'visitor');
  await service.getBySlug(list.slug, undefined, 'manual', 'visitor');
  expect((await service.getBySlug(list.slug)).views).toBe(1);
  await service.remove(user.id, list.slug);
  await service.create(user.id, { title: 'Neve' });
  const where = { userId: user.id, action: 'CommunityList' };
  expect(await db.communityXpEvent.count({ where })).toBe(1);
  await Promise.all(
    ['Ação', 'Drama', 'Romance'].map((title) =>
      service.create(user.id, { title }),
    ),
  );
  expect(await db.communityXpEvent.count({ where })).toBe(2);
  const community = getApp().get(CommunityService);
  expect((await community.ranking(undefined, 1, user.id)).progress?.xp).toBe(
    20,
  );
  await db.communityXpEvent.updateMany({
    where,
    data: { createdAt: new Date('2020-01-01') },
  });
  expect((await community.ranking('2020-T1', 1, user.id)).progress?.xp).toBe(
    20,
  );
  expect((await community.ranking(undefined, 1, user.id)).progress).toBeNull();
});

it('filters random draws, counts actual views in each window and sends mentions subject to preferences', async () => {
  const db = getPrismaService();
  const user = await createTestUser('anime@example.test');
  await db.user.update({
    where: { id: user.id },
    data: { userName: 'winter' },
  });
  const slug = randomUUID();
  const anime = await db.anime.create({
    data: {
      title: 'Neve',
      slug,
      audio: 'DUBLADO',
      rating: 9,
      genres: { create: { slug, name: slug } },
      episodes: { create: { number: 1 } },
    },
    include: { episodes: true },
  });
  try {
    const svc = getApp().get(AnimeService);
    const editor = await createTestUser('editor@example.test');
    await db.user.update({
      where: { id: editor.id },
      data: { userName: 'guest' },
    });
    const lists = getApp().get(CommunityListsService);
    const list = await lists.create(user.id, {
      title: 'Winter',
      isPublic: false,
      isCollaborative: true,
    });
    await lists.addCollaborator(user.id, list.slug, 'guest');
    const edited = await lists.addItem(editor.id, list.slug, {
      animeId: anime.id,
      note: 'Primeiro',
    });
    expect(edited.items[0]?.addedById).toBe(editor.id);
    expect(edited._count.items).toBe(1);
    expect(
      await svc.findRandom({ genre: slug, excludeInLists: 'true' }, editor.id),
    ).toBeNull();
    await lists.update(user.id, list.slug, { isCollaborative: false });
    await expect(lists.getBySlug(list.slug, editor.id)).rejects.toThrow();
    await lists.removeItem(user.id, list.slug, edited.items[0]!.id);
    await lists.remove(user.id, list.slug);
    const submissions = getApp().get(CommunityService);
    const ticket = await db.animeRequest.create({
      data: { title: 'Neve', userId: editor.id },
    });
    await submissions.adminUpdateRequestStatus(ticket.id, 'RESOLVED', 'Pronto');
    expect(await submissions.mine(user.id)).toHaveLength(0);
    expect((await submissions.mine(editor.id))[0]?.adminNote).toBe('Pronto');
    expect(
      (
        await db.notification.findFirst({
          where: { userId: editor.id, type: 'REQUEST_FULFILLED' },
        })
      )?.linkUrl,
    ).toBe('/configuracoes#submission-' + ticket.id);

    expect(
      (await svc.findRandom({ genre: slug, minRating: 8, audio: 'DUBLADO' }))
        ?.slug,
    ).toBe(slug);
    expect(
      await svc.findRandom({ genre: slug, excludeIds: anime.id }),
    ).toBeNull();
    await db.userAnimeList.create({
      data: { animeId: anime.id, userId: user.id, status: 'COMPLETED' },
    });
    for (const q of [{ excludeWatched: 'true' }, { excludeInLists: 'true' }]) {
      expect(await svc.findRandom({ ...q, genre: slug }, user.id)).toBeNull();
    }
    await db.episode.update({
      where: { id: anime.episodes[0]!.id },
      data: { views: { increment: 1 } },
    });
    await db.episodeView.createMany({
      data: [2, 9, 32].map((days) => ({
        animeId: anime.id,
        createdAt: new Date(Date.now() - days * 86400000),
      })),
    });
    for (const [window, count] of [
      ['24h', 1],
      ['7d', 2],
      ['30d', 3],
    ] as const) {
      const result = await svc.trends({ window, genre: slug });
      expect(result.data[0]?.views).toBe(count);
    }
    const author = await createTestUser('friend@example.test');
    const comment = await db.comment.create({
      data: { userId: author.id, animeId: anime.id, content: '@winter' },
    });
    const notifications = getApp().get(NotificationService);
    await notifications.updatePreference(user.id, 'MENTION', 'IN_APP', false);
    await notifications.mentions(author.id, comment.id, comment.content);
    expect((await notifications.list(user.id)).data).toHaveLength(0);
    await notifications.updatePreference(user.id, 'MENTION', 'IN_APP', true);
    await notifications.mentions(author.id, comment.id, comment.content);
    expect((await notifications.list(user.id)).data[0]?.deepLink).toBe(
      '/animes/' + slug + '#comment-' + comment.id,
    );
  } finally {
    await db.anime.delete({ where: { id: anime.id } });
    await db.genre.delete({ where: { slug } });
  }
});

it('immediately invalidates both access and refresh on another device', async () => {
  const account = await createTestUser(
    'sessions@example.test',
    'Test123!',
    'Sessões',
    'USER',
    true,
  );
  const auth = getApp().get(AuthService);
  const login = () =>
    auth.login({ email: account.email, password: 'Test123!' });
  const first = await login();
  const second = await login();
  const client = request(getHttpServer());
  const current = 'Bearer ' + first.access_token;
  const sessions = await client
    .get('/auth/sessions')
    .set('Authorization', current)
    .expect(200);
  expect(sessions.body).toHaveLength(2);
  await client
    .delete('/auth/sessions/others')
    .set('Authorization', current)
    .expect(200);
  await client
    .get('/auth/sessions')
    .set('Authorization', 'Bearer ' + second.access_token)
    .expect(401);
  await expect(
    auth.refreshTokens(account.id, second.refresh_token),
  ).rejects.toThrow();
  await client
    .delete('/auth/sessions/all')
    .set('Authorization', current)
    .expect(200);
  await client.get('/auth/sessions').set('Authorization', current).expect(401);
});

import { NotificationType } from '@prisma/client';
import { NotificationService } from '@/notification/notification.service';
import { getPrismaService } from './setup/e2e.setup';

describe('Smart Notifications (e2e)', () => {
  it('agrupa notificações por tipo com unreadCount preciso e deduplica alerta de novo episódio por userId + episodeId', async () => {
    const prisma = getPrismaService();
    const service = new NotificationService(prisma);
    const suffix = crypto.randomUUID().slice(0, 8);

    const user = await prisma.user.create({
      data: {
        email: `notif-${suffix}@test.local`,
        password: 'hashed-password',
        name: 'Notif User',
        userName: `notif_${suffix}`,
        isVerified: true,
      },
    });
    const anime = await prisma.anime.create({
      data: {
        slug: `notif-anime-${suffix}`,
        title: `Notif Anime ${suffix}`,
        status: 'LANCAMENTO',
        audio: 'LEGENDADO',
        published: true,
      },
    });
    const episode = await prisma.episode.create({
      data: {
        animeId: anime.id,
        season: 1,
        number: 1,
        title: 'Episódio 1',
      },
    });

    try {
      await prisma.favorite.create({
        data: { userId: user.id, animeId: anime.id },
      });

      // Dispara duas vezes concorrentemente para o mesmo episódio — não pode duplicar
      const [first, second] = await Promise.all([
        service.notifyNewEpisode(
          anime.id,
          anime.title,
          1,
          anime.slug,
          episode.id,
        ),
        service.notifyNewEpisode(
          anime.id,
          anime.title,
          1,
          anime.slug,
          episode.id,
        ),
      ]);
      expect(first.count + second.count).toBe(1);

      // Adiciona notificação com URL externa insegura para validar sanitização
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: NotificationType.SYSTEM,
          title: 'Aviso teste',
          linkUrl: 'https://evil.example/steal',
          read: false,
        },
      });

      const list = await service.list(user.id, 1, 20, false, {
        groupBy: 'type',
      });
      expect(list.unreadCount).toBe(2);
      expect(list.groups).toHaveLength(2);

      const newEp = list.data.find(
        (n) => n.type === NotificationType.NEW_EPISODE,
      );
      expect(newEp?.groupKey).toBe('NEW_EPISODE');
      expect(newEp?.targetUrl).toBe(`/animes/${anime.slug}/1`);

      const system = list.data.find((n) => n.type === NotificationType.SYSTEM);
      expect(system?.targetUrl).toBe('/notificacoes');

      const filtered = await service.list(user.id, 1, 20, false, {
        type: NotificationType.NEW_EPISODE,
      });
      expect(filtered.data).toHaveLength(1);
      expect(filtered.unreadCount).toBe(2);
      expect(filtered.groups).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: NotificationType.NEW_EPISODE,
            unreadCount: 1,
          }),
          expect.objectContaining({
            type: NotificationType.SYSTEM,
            unreadCount: 1,
            items: [],
          }),
        ]),
      );
    } finally {
      await prisma.notification.deleteMany({ where: { userId: user.id } });
      await prisma.favorite.deleteMany({ where: { userId: user.id } });
      await prisma.anime.delete({ where: { id: anime.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});

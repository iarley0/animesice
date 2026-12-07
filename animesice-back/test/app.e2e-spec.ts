import request from 'supertest';
import { type App } from 'supertest/types';
import { PrismaService } from '@/prisma/prisma.service';
import { getApp, getPrismaService } from './setup/e2e.setup';

describe('AppController (e2e)', () => {
  it('/ (GET)', () => {
    const app = getApp();
    return request(app.getHttpServer() as App)
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('closes its PostgreSQL connections when Prisma disconnects', async () => {
    const prisma = new PrismaService();
    const sessions = await prisma.$queryRaw<
      { pid: number }[]
    >`SELECT pg_backend_pid() AS pid`;
    await prisma.$disconnect();

    await expect(getPrismaService().$queryRaw`
      SELECT pid FROM pg_stat_activity WHERE pid = ${sessions[0]!.pid}
    `).resolves.toEqual([]);
  });
});

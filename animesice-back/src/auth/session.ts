import { PrismaService } from '@/prisma/prisma.service';
export async function activeSession(
  db: PrismaService,
  userId: string,
  sid: unknown,
) {
  if (typeof sid !== 'string' || !sid) return false;
  const row = await db.refreshToken.findFirst({
    where: {
      userId,
      family: sid,
      replacedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, updatedAt: true },
  });
  if (!row) return false;
  if (Date.now() - row.updatedAt.getTime() > 60000)
    await db.refreshToken.updateMany({
      where: { id: row.id, replacedAt: null },
      data: { updatedAt: new Date() },
    });
  return true;
}

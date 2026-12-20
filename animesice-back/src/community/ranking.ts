import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

export function quarter(date: Date) {
  return (
    date.getUTCFullYear() + '-T' + (1 + Math.floor(date.getUTCMonth() / 3))
  );
}
export async function ranking(
  db: PrismaService,
  season = quarter(new Date()),
  page = 1,
  userId?: string,
  limit = 20,
) {
  if (!/^20\d\d-T[1-4]$/.test(season))
    throw new BadRequestException('Temporada inválida.');
  const month = (Number(season[6]) - 1) * 3;
  const year = Number(season.slice(0, 4));
  const start = new Date(Date.UTC(year, month));
  const end = new Date(Date.UTC(year, month + 3));
  const [rows, seasons, rules] = await Promise.all([
    db.$queryRaw<
      {
        id: string;
        name: string | null;
        userName: string | null;
        avatar: string | null;
        xp: number;
        position: number;
        total: number;
      }[]
    >`
 WITH board AS (
 SELECT u.id,u.name,u."userName",u.avatar,sum(e.points)::int xp,
 row_number() OVER(ORDER BY sum(e.points) DESC,u.id)::int position,count(*) OVER()::int total
 FROM "CommunityXpEvent" e JOIN "User" u ON e."userId"=u.id
 LEFT JOIN "PrivacySettings" p ON p."userId"=u.id
 WHERE coalesce(p."profilePublic",true) AND e."createdAt">=${start} AND e."createdAt"<${end}
 GROUP BY u.id)
 SELECT * FROM board WHERE position BETWEEN ${(page - 1) * limit + 1} AND ${page * limit} OR id=${userId ?? ''} ORDER BY position`,
    db.$queryRaw<
      { season: string }[]
    >`SELECT DISTINCT to_char("createdAt",'YYYY-"T"Q') season FROM "CommunityXpEvent" ORDER BY 1 DESC`,
    db.communityXpRule.findMany({ orderBy: { action: 'asc' } }),
  ]);
  const board = rows.map((row) => ({
    ...row,
    level: 1 + Math.floor(row.xp / 100),
    badge:
      row.xp >= 1100
        ? 'Lendário'
        : row.xp >= 500
          ? 'Aurora'
          : row.xp >= 200
            ? 'Safira'
            : 'Cristal',
  }));
  return {
    season,
    seasons: [
      ...new Set([quarter(new Date()), ...seasons.map((s) => s.season)]),
    ],
    rules,
    data: board.filter(
      (row) =>
        row.position > (page - 1) * limit && row.position <= page * limit,
    ),
    progress: board.find((row) => row.id === userId) ?? null,
    totalPages: Math.ceil((rows[0]?.total ?? 0) / limit),
  };
}

#!/usr/bin/env ts-node
/**
 * reset-gacha-rank.ts — reset ÚNICO do placar de pontos do gacha.
 *
 * Antes de zerar, soma o total atual de cada usuário (SUM de
 * UserCard.rankedValue, mesma definição do placar) ao User.global_points
 * já existente (coluna "global_points") — aditivo de propósito: um ajuste
 * GLOBAL de admin feito entre o deploy da migration e esta execução é
 * preservado, não sobrescrito. Depois zera rankedValue de todas as cartas
 * (e o ajuste de rank, que é o reset do placar). O Global Points efetivo
 * passa a ser global_points + SUM(rankedValue), e o rank efetivo volta a
 * contar só o que for ganho depois do reset.
 *
 * Idempotência: um marcador em SiteSetting
 * (gacha_rank_reset_global_points_v1) é gravado na MESMA transação do
 * snapshot+reset. Rodar de novo — inclusive depois de pontos novos — é
 * no-op: nunca sobrescreve o snapshot com zero nem apaga ganho posterior.
 *
 * Pré-requisito: colunas da migração 20261214120000_gacha_rank_global_points
 * aplicadas (prisma migrate deploy). Prefira rodar em horário de baixo
 * tráfego: a transação trava "User" e "UserCard" até o commit.
 *
 * Uso: ts-node scripts/reset-gacha-rank.ts [--dry]
 * Env: DATABASE_URL
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const MARKER_KEY = 'gacha_rank_reset_global_points_v1';

function createPrismaClient(): PrismaClient {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || '' });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

async function main() {
  const dry =
    process.argv.includes('--dry') || process.argv.includes('--dry-run');

  const marker = await prisma.siteSetting.findUnique({
    where: { key: MARKER_KEY },
  });
  if (marker) {
    console.log(
      `[RESET] Já executado em ${marker.value ?? 'data desconhecida'} (marcador ${MARKER_KEY}). Nada a fazer — snapshot preservado.`,
    );
    await prisma.$disconnect();
    return;
  }

  const sums = await prisma.userCard.groupBy({
    by: ['userId'],
    _sum: { rankedValue: true },
  });
  const totalUsers = await prisma.user.count();
  const snapshotTotal = sums.reduce(
    (acc, sum) => acc + (sum._sum.rankedValue ?? 0),
    0,
  );
  console.log(
    `[RESET] ${sums.length} usuários com cartas, ${totalUsers} usuários no total, ${snapshotTotal} pontos no placar atual.`,
  );
  if (dry) {
    console.log('[RESET] --dry: nenhuma escrita feita.');
    await prisma.$disconnect();
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "UserCard" IN SHARE ROW EXCLUSIVE MODE`;
    await tx.$executeRaw`LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE`;
    await tx.$executeRaw`LOCK TABLE "SiteSetting" IN SHARE ROW EXCLUSIVE MODE`;

    const applied = await tx.siteSetting.findUnique({
      where: { key: MARKER_KEY },
    });
    if (applied) {
      console.log(
        '[RESET] Marcador criado por outra execução. Abortando sem escrever.',
      );
      return;
    }

    const usersUpdated = await tx.$executeRaw`
      UPDATE "User" AS u
      SET "global_points" = u."global_points" + COALESCE(
            (SELECT SUM(c."rankedValue") FROM "UserCard" AS c WHERE c."userId" = u.id),
            0
          ),
          "rank_points_adjustment" = 0
    `;
    const cardsReset = await tx.$executeRaw`
      UPDATE "UserCard" SET "rankedValue" = 0 WHERE "rankedValue" <> 0
    `;
    await tx.siteSetting.create({
      data: { key: MARKER_KEY, value: new Date().toISOString() },
    });
    console.log(
      `[RESET] Snapshot gravado em global_points para ${usersUpdated} usuários; rankedValue zerado em ${cardsReset} cartas.`,
    );
  });

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error('[RESET] Falhou:', e);
  process.exit(1);
});

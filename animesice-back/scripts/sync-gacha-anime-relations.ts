#!/usr/bin/env ts-node
/** Importa relações como propostas revisáveis; nunca altera conjuntos.
 * Uso: ts-node scripts/sync-gacha-anime-relations.ts [--provider anilist|mal] [--apply] [--limit N]
 * Sem --apply, executa somente relatório dry-run.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { AniListClient } from '../src/watchtower/anilist-client.service';

const prisma = new PrismaClient({
  adapter: new PrismaPg(
    new Pool({ connectionString: process.env.DATABASE_URL || '' }),
  ),
});
const client = new AniListClient();
const MAL = 'https://api.myanimelist.net/v2';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Relation = {
  provider: string;
  sourceExternalId: number;
  targetExternalId: number;
  relationType: string;
  sourceAnimeId: string;
  targetAnimeId: string | null;
};

async function malRelations(
  malId: number,
): Promise<Array<{ id: number; relationType: string }>> {
  const key = process.env.MAL_CLIENT_ID;
  if (!key) throw new Error('MAL_CLIENT_ID ausente.');
  await sleep(1200);
  const response = await fetch(`${MAL}/anime/${malId}?fields=related_anime`, {
    headers: { 'X-MAL-CLIENT-ID': key },
  });
  if (response.status === 403 || response.status === 429) {
    throw new Error(
      `MAL respondeu HTTP ${response.status}; interrompendo sync conservadora.`,
    );
  }
  if (!response.ok)
    throw new Error(
      `MAL respondeu HTTP ${response.status} para anime ${malId}.`,
    );
  const data = (await response.json()) as {
    related_anime?: Array<{
      node: { id: number };
      relation_type?: string;
      relation_type_formatted?: string;
    }>;
  };
  return (data.related_anime ?? []).map((item) => ({
    id: item.node.id,
    relationType:
      item.relation_type ?? item.relation_type_formatted ?? 'UNKNOWN',
  }));
}

async function main() {
  const args = process.argv.slice(2);
  const providerArg = args.includes('--provider')
    ? args[args.indexOf('--provider') + 1]
    : 'anilist';
  if (!['anilist', 'mal'].includes(providerArg))
    throw new Error('--provider deve ser anilist ou mal.');
  const provider = providerArg.toUpperCase();
  const apply = args.includes('--apply');
  const limitArg = args.indexOf('--limit');
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) || 0 : 0;
  const animes = await prisma.anime.findMany({
    where:
      provider === 'ANILIST'
        ? { anilistId: { not: null } }
        : { malId: { not: null } },
    select: { id: true, anilistId: true, malId: true },
    orderBy: { id: 'asc' },
    ...(limit > 0 ? { take: limit } : {}),
  });
  const localByExternalId = new Map(
    animes.map((anime) => [
      provider === 'ANILIST' ? anime.anilistId! : anime.malId!,
      anime.id,
    ]),
  );
  const candidates: Relation[] = [];
  for (const [index, anime] of animes.entries()) {
    const sourceExternalId =
      provider === 'ANILIST' ? anime.anilistId! : anime.malId!;
    const related =
      provider === 'ANILIST'
        ? (await client.mediaRelations(sourceExternalId))
            .filter((edge) => edge.node.type === 'ANIME')
            .map((edge) => ({
              id: edge.node.id,
              relationType: edge.relationType,
            }))
        : await malRelations(sourceExternalId);
    for (const relation of related) {
      const targetAnimeId = localByExternalId.get(relation.id) ?? null;
      candidates.push({
        provider,
        sourceExternalId,
        targetExternalId: relation.id,
        relationType: relation.relationType,
        sourceAnimeId: anime.id,
        targetAnimeId,
      });
    }
    console.log(
      `[relations] ${index + 1}/${animes.length}: ${candidates.length} propostas coletadas`,
    );
  }

  console.log(
    `[relations] ${provider} ${apply ? 'APPLY' : 'DRY-RUN'}: ${candidates.length} propostas; ${candidates.filter((item) => !item.targetAnimeId).length} destinos fora do catálogo.`,
  );
  for (const item of candidates) {
    console.log(
      `  ${item.sourceExternalId} --${item.relationType}--> ${item.targetExternalId}${item.targetAnimeId ? '' : ' (sem Anime local)'}`,
    );
  }
  if (!apply) return;

  await prisma.$transaction(async (tx) => {
    for (const item of candidates) {
      await tx.gachaAnimeRelationCandidate.upsert({
        where: {
          provider_sourceExternalId_targetExternalId_relationType: {
            provider: item.provider,
            sourceExternalId: item.sourceExternalId,
            targetExternalId: item.targetExternalId,
            relationType: item.relationType,
          },
        },
        update: {
          sourceAnimeId: item.sourceAnimeId,
          targetAnimeId: item.targetAnimeId,
          observedAt: new Date(),
        },
        create: item,
      });
    }
  });
}

void main()
  .catch((error) => {
    console.error('[relations] fatal:', (error as Error).message);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());

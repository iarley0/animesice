#!/usr/bin/env ts-node
/**
 * Cria conjuntos canônicos iniciais sem unir grupos existentes.
 * Uso: ts-node scripts/backfill-gacha-catalog-sets.ts [--apply]
 * Sem --apply, executa somente relatório dry-run.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { buildLegacySetPlan } from '../src/gacha/catalog-set-migration';

const prisma = new PrismaClient({
  adapter: new PrismaPg(
    new Pool({ connectionString: process.env.DATABASE_URL || '' }),
  ),
});

async function main() {
  const apply = process.argv.includes('--apply');
  const [animes, cards, wishlists] = await Promise.all([
    prisma.anime.findMany({
      select: { id: true, title: true },
      orderBy: { id: 'asc' },
    }),
    prisma.card.findMany({
      select: {
        id: true,
        animeId: true,
        animeTitle: true,
        anime: { select: { title: true } },
        gachaSetId: true,
        gachaSetAssignmentSource: true,
      },
      orderBy: { id: 'asc' },
    }),
    prisma.gachaSetWishlist.findMany({
      select: {
        id: true,
        userId: true,
        animeId: true,
        animeTitle: true,
        gachaSetId: true,
      },
      orderBy: { id: 'asc' },
    }),
  ]);
  const plan = buildLegacySetPlan(
    animes,
    cards.map((card) => ({ ...card, catalogTitle: card.anime?.title ?? null })),
    wishlists,
  );
  const assignedCards = new Set(
    cards.filter((card) => card.gachaSetId).map((card) => card.id),
  );

  console.log(`[gacha-set-backfill] ${apply ? 'APPLY' : 'DRY-RUN'}`);
  console.log(
    `  animes: ${animes.length}; cards: ${cards.length}; sem set: ${cards.length - assignedCards.size}`,
  );
  console.log(
    `  wishlists de set: ${wishlists.length}; já atribuídas preservadas: ${plan.preservedWishlists.length}`,
  );
  console.log(
    `  destinos iniciais: ${plan.targets.length}; colisões de wishlist: ${plan.wishlistCollisions.length}`,
  );
  for (const target of plan.targets) {
    const cardsCount = [...plan.cardSetKeys.values()].filter(
      (key) => key === target.legacyKey,
    ).length;
    const wishlistCount = [...plan.wishlistSetKeys.values()].filter(
      (key) => key === target.legacyKey,
    ).length;
    console.log(
      `  ${target.legacyKey}: ${cardsCount} cartas, ${wishlistCount} wishlists — ${target.title}`,
    );
  }
  for (const collision of plan.wishlistCollisions) {
    console.warn(
      `  REVISAR: wishlist duplicada em ${collision.key.replace('\u0000', '/')}: ${collision.ids.join(', ')}`,
    );
  }
  for (const card of plan.preservedCardAssignments) {
    if (card.source === 'MANUAL') {
      console.warn(
        `  PRESERVAR: atribuição manual da carta ${card.id} (${card.gachaSetId})`,
      );
    }
  }

  if (!apply) return;
  if (plan.wishlistCollisions.length) {
    throw new Error(
      'Colisões de wishlist precisam de revisão; backfill não aplicado.',
    );
  }

  await prisma.$transaction(async (tx) => {
    const setIds = new Map<string, string>();
    for (const target of plan.targets) {
      const set = await tx.gachaCatalogSet.upsert({
        where: { legacyKey: target.legacyKey },
        update: {},
        create: { legacyKey: target.legacyKey, title: target.title },
        select: { id: true },
      });
      let setId = set.id;
      if (target.animeId) {
        const mapping = await tx.gachaSetAnime.upsert({
          where: { animeId: target.animeId },
          update: {},
          create: {
            animeId: target.animeId,
            gachaSetId: set.id,
            source: 'LEGACY',
          },
          select: { gachaSetId: true },
        });
        setId = mapping.gachaSetId;
      }
      setIds.set(target.legacyKey, setId);
    }

    for (const card of cards) {
      if (card.gachaSetId) continue;
      const targetKey = plan.cardSetKeys.get(card.id)!;
      await tx.card.update({
        where: { id: card.id },
        data: {
          gachaSetId: setIds.get(targetKey)!,
          gachaSetAssignmentSource: 'LEGACY',
          ...(card.animeId
            ? {
                appearances: {
                  upsert: {
                    where: {
                      cardId_animeId: {
                        cardId: card.id,
                        animeId: card.animeId,
                      },
                    },
                    update: {},
                    create: {
                      animeId: card.animeId,
                      source: 'LEGACY',
                    },
                  },
                },
              }
            : {}),
        },
      });
    }

    for (const wishlist of wishlists) {
      if (wishlist.gachaSetId) continue;
      const targetKey = plan.wishlistSetKeys.get(wishlist.id)!;
      await tx.gachaSetWishlist.update({
        where: { id: wishlist.id },
        data: { gachaSetId: setIds.get(targetKey)! },
      });
    }
  });
  console.log('[gacha-set-backfill] concluído sem mesclar conjuntos.');
}

void main()
  .catch((error) => {
    console.error('[gacha-set-backfill] fatal:', (error as Error).message);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());

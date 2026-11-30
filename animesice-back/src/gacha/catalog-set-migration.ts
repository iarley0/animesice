export type LegacySetTarget = {
  legacyKey: string;
  title: string;
  animeId: string | null;
};

export type LegacyCardAssignment = {
  id: string;
  animeId: string | null;
  animeTitle: string | null;
  catalogTitle: string | null;
  gachaSetId: string | null;
  gachaSetAssignmentSource: string;
};

export type LegacySetWishlist = {
  id: string;
  userId: string;
  animeId: string | null;
  animeTitle: string | null;
  gachaSetId: string | null;
};

export function legacySetTarget(
  animeId: string | null,
  animeTitle: string | null,
  catalogTitle?: string | null,
): LegacySetTarget {
  const title = animeTitle?.trim() ?? '';
  return {
    legacyKey: animeId ? `anime:${animeId}` : `orphan:${title}`,
    title:
      (animeId && (catalogTitle || title)) || title || 'Sem obra associada',
    animeId,
  };
}

export function buildLegacySetPlan(
  animes: Array<{ id: string; title: string }>,
  cards: LegacyCardAssignment[],
  wishlists: LegacySetWishlist[],
) {
  const targets = new Map<string, LegacySetTarget>();
  const animeTitles = new Map(animes.map((anime) => [anime.id, anime.title]));
  for (const anime of animes) {
    const target = legacySetTarget(anime.id, anime.title, anime.title);
    targets.set(target.legacyKey, target);
  }
  const cardSetKeys = new Map<string, string>();
  const wishlistSetKeys = new Map<string, string>();
  const appearancePairs = new Set<string>();

  for (const card of cards) {
    const target = legacySetTarget(
      card.animeId,
      card.animeTitle,
      card.catalogTitle ||
        (card.animeId && animeTitles.get(card.animeId)) ||
        null,
    );
    targets.set(target.legacyKey, target);
    cardSetKeys.set(card.id, target.legacyKey);
    if (card.animeId) appearancePairs.add(`${card.id}\u0000${card.animeId}`);
  }

  const wishlistDestinations = new Map<string, string[]>();
  const preservedWishlists = new Set<string>();
  const seenWishlists = new Set<string>();
  for (const wishlist of wishlists) {
    const target = legacySetTarget(
      wishlist.animeId,
      wishlist.animeTitle,
      (wishlist.animeId && animeTitles.get(wishlist.animeId)) || null,
    );
    targets.set(target.legacyKey, target);
    if (!wishlist.gachaSetId)
      wishlistSetKeys.set(wishlist.id, target.legacyKey);
    if (wishlist.gachaSetId) {
      preservedWishlists.add(wishlist.id);
      continue;
    }
    const key = `${wishlist.userId}\u0000${target.legacyKey}`;
    if (seenWishlists.has(key)) {
      const ids = wishlistDestinations.get(key) ?? [];
      ids.push(wishlist.id);
      wishlistDestinations.set(key, ids);
    } else {
      seenWishlists.add(key);
      wishlistDestinations.set(key, [wishlist.id]);
    }
  }

  return {
    targets: [...targets.values()],
    cardSetKeys,
    wishlistSetKeys,
    appearancePairs,
    preservedCardAssignments: cards
      .filter((card) => card.gachaSetId)
      .map((card) => ({
        id: card.id,
        gachaSetId: card.gachaSetId!,
        source: card.gachaSetAssignmentSource,
      })),
    preservedWishlists: [...preservedWishlists],
    wishlistCollisions: [...wishlistDestinations.entries()]
      .filter(([, ids]) => ids.length > 1)
      .map(([key, ids]) => ({ key, ids })),
  };
}

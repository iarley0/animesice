import { isOnAir } from "./status.ts";
import type { Anime } from "@/types";

export interface HomeShelvesInput {
  trending: Anime[];
  animes: Anime[];
  recent: Anime[];
}

export interface HomeShelves {
  hero: Anime[];
  onAir: Anime[];
  trending: Anime[];
  topRated: Anime[];
  recent: Anime[];
}

function dedupeBySlug<T extends { slug: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (seen.has(item.slug)) continue;
    seen.add(item.slug);
    result.push(item);
  }
  return result;
}

function excludeSlugs<T extends { slug: string }>(
  items: readonly T[],
  excluded: ReadonlySet<string>,
): T[] {
  return items.filter((item) => !excluded.has(item.slug));
}

/**
 * Remove duplicatas por `slug` dentro de cada lista e impede que itens de
 * `primary` reapareçam logo em seguida em `secondary`.
 */
export function dedupeConsecutive<T extends { slug: string }>(
  primary: readonly T[],
  secondary: readonly T[],
): { primary: T[]; secondary: T[] } {
  const dedupedPrimary = dedupeBySlug(primary);
  const primarySlugs = new Set(dedupedPrimary.map((item) => item.slug));
  const dedupedSecondary = excludeSlugs(dedupeBySlug(secondary), primarySlugs);
  return { primary: dedupedPrimary, secondary: dedupedSecondary };
}

/**
 * Organiza as prateleiras da Home evitando duplicatas em seções consecutivas
 * (Hero -> No ar agora -> Em alta agora -> Melhores avaliados -> Acabaram de chegar).
 */
export function buildHomeShelves(input: HomeShelvesInput): HomeShelves {
  const trendingAll = dedupeBySlug(input.trending);
  const animesAll = dedupeBySlug(input.animes);
  const recentAll = dedupeBySlug(input.recent);

  const hero = trendingAll.slice(0, 6);
  const heroSlugs = new Set(hero.map((item) => item.slug));

  const onAir = dedupeBySlug(animesAll.filter((item) => isOnAir(item.status)));
  const onAirSlugs = new Set(onAir.map((item) => item.slug));

  const trendingNoHeroNoOnAir = trendingAll.filter(
    (item) => !heroSlugs.has(item.slug) && !onAirSlugs.has(item.slug),
  );
  // Quando sobra menos de 1 item após remover Hero e No ar agora, mantém itens
  // fora de "No ar agora" para garantir zero duplicatas contra a faixa anterior.
  const trending =
    trendingNoHeroNoOnAir.length > 0
      ? trendingNoHeroNoOnAir
      : excludeSlugs(trendingAll, onAirSlugs);

  const beforeTopRated = trending.length > 0 ? trending : onAir;
  const beforeTopRatedSlugs = new Set(beforeTopRated.map((item) => item.slug));
  const topRated = excludeSlugs(animesAll, beforeTopRatedSlugs);

  const beforeRecent =
    topRated.length > 0 ? topRated : trending.length > 0 ? trending : onAir;
  const beforeRecentSlugs = new Set(beforeRecent.map((item) => item.slug));
  const recent = excludeSlugs(recentAll, beforeRecentSlugs);

  return { hero, onAir, trending, topRated, recent };
}

import assert from "node:assert/strict";
import {
  buildHomeShelves,
  dedupeConsecutive,
} from "../src/lib/home-shelves.ts";

function anime(slug, status = "FINALIZADO") {
  return {
    id: slug,
    slug,
    title: slug,
    synopsis: null,
    coverImage: null,
    bannerImage: null,
    rating: null,
    ageRating: null,
    status,
    audio: "LEGENDADO",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function assertNoOverlap(a, b, label) {
  const setA = new Set(a.map((item) => item.slug));
  const overlap = b.map((item) => item.slug).filter((slug) => setA.has(slug));
  assert.deepEqual(overlap, [], `expected no overlap for ${label}`);
}

function assertUnique(list, label) {
  const slugs = list.map((item) => item.slug);
  assert.equal(new Set(slugs).size, slugs.length, `expected unique slugs in ${label}`);
}

// 1. Standard case (> 6 trending items) with overlaps everywhere
const trendingFull = [
  anime("a1", "LANCAMENTO"),
  anime("a2", "FINALIZADO"),
  anime("a3", "LANCAMENTO"),
  anime("a4", "FINALIZADO"),
  anime("a5", "FINALIZADO"),
  anime("a6", "FINALIZADO"),
  anime("a7", "FINALIZADO"),
  anime("a8", "LANCAMENTO"),
  anime("a9", "FINALIZADO"),
  anime("a9", "FINALIZADO"), // duplicate input
];
const animesFull = [
  anime("a1", "LANCAMENTO"),
  anime("a3", "LANCAMENTO"),
  anime("a8", "LANCAMENTO"),
  anime("a7", "FINALIZADO"),
  anime("a10", "FINALIZADO"),
  anime("a11", "FINALIZADO"),
  anime("a10", "FINALIZADO"), // duplicate input
];
const recentFull = [
  anime("a10", "FINALIZADO"),
  anime("a11", "FINALIZADO"),
  anime("a12", "LANCAMENTO"),
  anime("a13", "FINALIZADO"),
  anime("a12", "LANCAMENTO"), // duplicate input
];

const shelves = buildHomeShelves({
  trending: trendingFull,
  animes: animesFull,
  recent: recentFull,
});

assert.deepEqual(
  shelves.hero.map((a) => a.slug),
  ["a1", "a2", "a3", "a4", "a5", "a6"],
);
assert.deepEqual(
  shelves.onAir.map((a) => a.slug),
  ["a1", "a3", "a8"],
);
assert.deepEqual(
  shelves.trending.map((a) => a.slug),
  ["a7", "a9"],
);
assert.deepEqual(
  shelves.topRated.map((a) => a.slug),
  ["a1", "a3", "a8", "a10", "a11"],
);
assert.deepEqual(
  shelves.recent.map((a) => a.slug),
  ["a12", "a13"],
);

assertUnique(shelves.hero, "hero");
assertUnique(shelves.onAir, "onAir");
assertUnique(shelves.trending, "trending");
assertUnique(shelves.topRated, "topRated");
assertUnique(shelves.recent, "recent");

assertNoOverlap(shelves.hero, shelves.trending, "hero vs trending");
assertNoOverlap(shelves.onAir, shelves.trending, "onAir vs trending");
assertNoOverlap(shelves.trending, shelves.topRated, "trending vs topRated");
assertNoOverlap(shelves.topRated, shelves.recent, "topRated vs recent");

// 2. Fallback when trending has <= 6 items (fewer than 1 item left after hero + onAir)
const smallShelves = buildHomeShelves({
  trending: [
    anime("s1", "LANCAMENTO"),
    anime("s2", "FINALIZADO"),
    anime("s3", "FINALIZADO"),
  ],
  animes: [
    anime("s1", "LANCAMENTO"),
    anime("s2", "FINALIZADO"),
    anime("s4", "FINALIZADO"),
  ],
  recent: [anime("s4", "FINALIZADO"), anime("s5", "FINALIZADO")],
});

assert.deepEqual(
  smallShelves.onAir.map((a) => a.slug),
  ["s1"],
);
assert.deepEqual(
  smallShelves.trending.map((a) => a.slug),
  ["s2", "s3"],
);
assertNoOverlap(smallShelves.onAir, smallShelves.trending, "small onAir vs trending");
assertNoOverlap(smallShelves.trending, smallShelves.topRated, "small trending vs topRated");
assertNoOverlap(smallShelves.topRated, smallShelves.recent, "small topRated vs recent");

// 3. When trending is completely covered by onAir, topRated excludes onAir
const allOnAirTrending = buildHomeShelves({
  trending: [anime("o1", "LANCAMENTO"), anime("o2", "LANCAMENTO")],
  animes: [
    anime("o1", "LANCAMENTO"),
    anime("o2", "LANCAMENTO"),
    anime("c1", "FINALIZADO"),
  ],
  recent: [anime("c1", "FINALIZADO"), anime("c2", "FINALIZADO")],
});

assert.deepEqual(allOnAirTrending.trending, []);
assert.deepEqual(
  allOnAirTrending.topRated.map((a) => a.slug),
  ["c1"],
);
assert.deepEqual(
  allOnAirTrending.recent.map((a) => a.slug),
  ["c2"],
);
assertNoOverlap(allOnAirTrending.onAir, allOnAirTrending.topRated, "allOnAir onAir vs topRated");
assertNoOverlap(allOnAirTrending.topRated, allOnAirTrending.recent, "allOnAir topRated vs recent");

// 4. When topRated is empty, recent excludes the preceding visible shelf
const emptyTopRated = buildHomeShelves({
  trending: [anime("t1", "FINALIZADO"), anime("t2", "FINALIZADO")],
  animes: [anime("t1", "FINALIZADO")],
  recent: [anime("t1", "FINALIZADO"), anime("t2", "FINALIZADO"), anime("r1", "FINALIZADO")],
});

assert.deepEqual(emptyTopRated.topRated, []);
assert.deepEqual(
  emptyTopRated.recent.map((a) => a.slug),
  ["r1"],
);

// 5. dedupeConsecutive for becauseYouWatched vs recommendations
const { primary: byw, secondary: recs } = dedupeConsecutive(
  [anime("x1"), anime("x2"), anime("x1")],
  [anime("x2"), anime("x3"), anime("x1"), anime("x4"), anime("x3")],
);
assert.deepEqual(
  byw.map((a) => a.slug),
  ["x1", "x2"],
);
assert.deepEqual(
  recs.map((a) => a.slug),
  ["x3", "x4"],
);
assertNoOverlap(byw, recs, "becauseYouWatched vs recommendations");

assert.deepEqual(dedupeConsecutive([], [anime("y1"), anime("y1")]), {
  primary: [],
  secondary: [anime("y1")],
});

console.log("All home-shelves checks passed successfully!");

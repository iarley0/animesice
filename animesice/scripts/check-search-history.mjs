import assert from "node:assert/strict";
import {
  MAX_AUTOCOMPLETE_RESULTS,
  MAX_RECENT_SEARCHES,
  SEARCH_HISTORY_KEY,
  addRecentSearch,
  clearRecentSearches,
  isEditableTarget,
  normalizeAutocompleteItems,
  readRecentSearches,
  removeRecentSearch,
} from "../src/lib/search-history.ts";

function createMemoryStorage() {
  const store = new Map();
  return {
    store,
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

// 1. addRecentSearch: trims, ignores empty, dedups case-insensitive moving to top, caps at 5
{
  const storage = createMemoryStorage();
  assert.deepEqual(addRecentSearch("", storage), []);
  assert.deepEqual(addRecentSearch("   ", storage), []);
  assert.equal(storage.getItem(SEARCH_HISTORY_KEY), null);

  addRecentSearch("  Frieren  ", storage);
  addRecentSearch("Dandadan", storage);
  addRecentSearch("One Piece", storage);
  addRecentSearch("Bleach", storage);
  addRecentSearch("Naruto", storage);
  assert.deepEqual(readRecentSearches(storage), [
    "Naruto",
    "Bleach",
    "One Piece",
    "Dandadan",
    "Frieren",
  ]);

  // Adding a 6th drops the oldest ("Frieren")
  const afterSixth = addRecentSearch("Solo Leveling", storage);
  assert.equal(afterSixth.length, MAX_RECENT_SEARCHES);
  assert.deepEqual(afterSixth, [
    "Solo Leveling",
    "Naruto",
    "Bleach",
    "One Piece",
    "Dandadan",
  ]);

  // Case-insensitive duplicate moves to top using the new casing
  const afterDedup = addRecentSearch("  one piece ", storage);
  assert.deepEqual(afterDedup, [
    "one piece",
    "Solo Leveling",
    "Naruto",
    "Bleach",
    "Dandadan",
  ]);
}

// 2. addRecentSearch truncates terms longer than 100 characters
{
  const storage = createMemoryStorage();
  const longTerm = `  ${"a".repeat(140)}  `;
  const saved = addRecentSearch(longTerm, storage);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].length, 100);
  assert.equal(saved[0], "a".repeat(100));
}

// 3. readRecentSearches is resilient to corrupted JSON, non-arrays, non-strings, and dupes
{
  const storage = createMemoryStorage();
  storage.setItem(SEARCH_HISTORY_KEY, "{broken-json");
  assert.deepEqual(readRecentSearches(storage), []);

  storage.setItem(SEARCH_HISTORY_KEY, JSON.stringify({ q: "frieren" }));
  assert.deepEqual(readRecentSearches(storage), []);

  storage.setItem(
    SEARCH_HISTORY_KEY,
    JSON.stringify([
      null,
      42,
      {},
      "   ",
      "  Cowboy Bebop ",
      "cowboy bebop",
      "Akira",
      "Monster",
      "Mushishi",
      "Vinland Saga",
      "Overflow Item",
    ]),
  );
  assert.deepEqual(readRecentSearches(storage), [
    "Cowboy Bebop",
    "Akira",
    "Monster",
    "Mushishi",
    "Vinland Saga",
  ]);
}

// 4. removeRecentSearch and clearRecentSearches
{
  const storage = createMemoryStorage();
  addRecentSearch("Frieren", storage);
  addRecentSearch("Akira", storage);

  const afterRemove = removeRecentSearch("frieren", storage);
  assert.deepEqual(afterRemove, ["Akira"]);

  // Removing the last term deletes the storage key
  const afterEmpty = removeRecentSearch("AKIRA", storage);
  assert.deepEqual(afterEmpty, []);
  assert.equal(storage.getItem(SEARCH_HISTORY_KEY), null);

  addRecentSearch("Bleach", storage);
  addRecentSearch("Naruto", storage);
  clearRecentSearches(storage);
  assert.equal(storage.getItem(SEARCH_HISTORY_KEY), null);
  assert.deepEqual(readRecentSearches(storage), []);
}

// 5. isEditableTarget works without DOM globals
{
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "textarea" }), true);
  assert.equal(isEditableTarget({ tagName: "Select" }), true);
  assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isEditableTarget({ isContentEditable: true }), true);

  assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: false }), false);
  assert.equal(isEditableTarget({ tagName: "BUTTON" }), false);
  assert.equal(isEditableTarget({ tagName: "A" }), false);
  assert.equal(isEditableTarget(null), false);
  assert.equal(isEditableTarget(undefined), false);
  assert.equal(isEditableTarget("INPUT"), false);
}

// 6. normalizeAutocompleteItems enforces limit 6, valid slugs, dedup, and field normalization
{
  assert.deepEqual(normalizeAutocompleteItems(null), []);
  assert.deepEqual(normalizeAutocompleteItems({ data: [] }), []);

  const raw = [
    null,
    "invalid",
    { slug: "", title: "Empty Slug" },
    { slug: "../admin", title: "Traversal" },
    { slug: "foo/bar", title: "Slash" },
    { slug: "bad slug", title: "Space" },
    { slug: "valid-no-title", title: "   " },
    {
      id: "id-1",
      slug: "frieren",
      title: "  Sousou no Frieren ",
      coverImage: " https://cdn.example/frieren.jpg ",
      year: 2023,
      audio: "LEGENDADO",
      status: "FINALIZADO",
    },
    // Duplicate slug (case-insensitive) should be ignored
    {
      id: "id-dup",
      slug: "FRIEREN",
      title: "Duplicate Frieren",
    },
    {
      id: "",
      slug: "dandadan-dublado",
      title: "Dan Da Dan",
      coverImage: "   ",
      year: "2024",
      audio: "DUBLADO",
      status: "LANCAMENTO",
    },
    { id: "id-3", slug: "anime-3", title: "Anime 3", year: 2020.5, audio: "INVALID" },
    { id: "id-4", slug: "anime-4", title: "Anime 4", year: 0 },
    { id: "id-5", slug: "anime-5", title: "Anime 5", year: 2022 },
    { id: "id-6", slug: "anime-6", title: "Anime 6", year: 2021 },
    { id: "id-7", slug: "anime-7", title: "Anime 7", year: 2019 },
  ];

  const items = normalizeAutocompleteItems(raw);
  assert.equal(items.length, MAX_AUTOCOMPLETE_RESULTS);
  assert.deepEqual(items[0], {
    id: "id-1",
    slug: "frieren",
    title: "Sousou no Frieren",
    coverImage: "https://cdn.example/frieren.jpg",
    year: 2023,
    audio: "LEGENDADO",
    status: "FINALIZADO",
  });
  assert.deepEqual(items[1], {
    id: "dandadan-dublado",
    slug: "dandadan-dublado",
    title: "Dan Da Dan",
    coverImage: null,
    year: null,
    audio: "DUBLADO",
    status: "LANCAMENTO",
  });
  assert.equal(items[2].year, null);
  assert.equal(items[2].audio, null);
  assert.equal(items[3].year, null);
  assert.equal(items[5].slug, "anime-6");

  // Custom limit
  assert.equal(normalizeAutocompleteItems(raw, 2).length, 2);
  assert.equal(normalizeAutocompleteItems(raw, 0).length, 0);
}

console.log("check-search-history: all assertions passed");

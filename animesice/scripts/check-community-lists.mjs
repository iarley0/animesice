import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPtCount,
  getListMosaicCovers,
  moveItemId,
  resolveToggleCount,
  shouldShowDiscord,
} from "../src/features/community-lists/logic.ts";

test("getListMosaicCovers prefers Sprint 2A mosaicCovers and caps at 4", () => {
  const covers = getListMosaicCovers({
    mosaicCovers: ["https://img/1.jpg", "", "https://img/2.jpg", "https://img/3.jpg", "https://img/4.jpg", "https://img/5.jpg"],
    items: [{ anime: { coverImage: "https://fallback/1.jpg" } }],
  });
  assert.deepEqual(covers, [
    "https://img/1.jpg",
    "https://img/2.jpg",
    "https://img/3.jpg",
    "https://img/4.jpg",
  ]);
});

test("getListMosaicCovers derives non-empty covers from items when mosaicCovers is absent", () => {
  const covers = getListMosaicCovers({
    items: [
      { anime: { coverImage: null } },
      { anime: { coverImage: "https://img/a.jpg" } },
      { anime: { coverImage: "  " } },
      { anime: { coverImage: "https://img/b.jpg" } },
    ],
  });
  assert.deepEqual(covers, ["https://img/a.jpg", "https://img/b.jpg"]);
});

test("moveItemId reorders immutably and ignores invalid indices", () => {
  const original = ["a", "b", "c", "d"];
  assert.deepEqual(moveItemId(original, 2, 0), ["c", "a", "b", "d"]);
  assert.deepEqual(moveItemId(original, 0, 3), ["b", "c", "d", "a"]);
  assert.deepEqual(moveItemId(original, 1, 1), original);
  assert.deepEqual(moveItemId(original, -1, 2), original);
  assert.deepEqual(moveItemId(original, 1, 99), original);
  assert.deepEqual(original, ["a", "b", "c", "d"]);
});

test("resolveToggleCount prefers authoritative server count and clamps at zero", () => {
  assert.equal(resolveToggleCount(5, true, 12), 12);
  assert.equal(resolveToggleCount(5, false, 0), 0);
  assert.equal(resolveToggleCount(5, true), 6);
  assert.equal(resolveToggleCount(0, false), 0);
});

test("formatPtCount handles singular and plural", () => {
  assert.equal(formatPtCount(1, "título", "títulos"), "1 título");
  assert.equal(formatPtCount(0, "título", "títulos"), "0 títulos");
  assert.equal(formatPtCount(1, "curtida", "curtidas"), "1 curtida");
  assert.equal(formatPtCount(4, "curtida", "curtidas"), "4 curtidas");
});

test("shouldShowDiscord respects showDiscord privacy and handles username-only payloads", () => {
  assert.equal(
    shouldShowDiscord({ showDiscord: false, discordUserId: "123", discordUsername: "ana" }),
    false,
  );
  assert.equal(
    shouldShowDiscord({ showDiscord: true, discordUsername: "ana" }),
    true,
  );
  assert.equal(
    shouldShowDiscord({ discordUserId: "123", discordUsername: null }),
    true,
  );
  assert.equal(
    shouldShowDiscord({ showDiscord: true, discordUserId: null, discordUsername: "  " }),
    false,
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  formatWatchTime,
  resolveAnimeWatchCta,
} from "../src/lib/anime-watch-cta.ts";

test("formatWatchTime formats seconds as mm:ss", () => {
  assert.equal(formatWatchTime(0), "00:00");
  assert.equal(formatWatchTime(65), "01:05");
  assert.equal(formatWatchTime(754.9), "12:34");
  assert.equal(formatWatchTime(-10), "00:00");
});

test("resolveAnimeWatchCta falls back to first episode when history is empty/unauthenticated", () => {
  assert.deepEqual(resolveAnimeWatchCta([1, 2, 3], null), {
    episodeNumber: 1,
    label: "Assistir ep. 1",
  });
  assert.deepEqual(resolveAnimeWatchCta([1, 2, 3], undefined), {
    episodeNumber: 1,
    label: "Assistir ep. 1",
  });
  assert.equal(resolveAnimeWatchCta([], null), null);
});

test("resolveAnimeWatchCta returns resume label for incomplete episode", () => {
  assert.deepEqual(
    resolveAnimeWatchCta([1, 2, 3], {
      completed: false,
      progress: 125,
      episode: { number: 2 },
    }),
    {
      episodeNumber: 2,
      label: "Continuar ep. 2 (02:05)",
    },
  );
});

test("resolveAnimeWatchCta advances to next episode when completed episode has successor", () => {
  assert.deepEqual(
    resolveAnimeWatchCta([1, 2, 3], {
      completed: true,
      progress: 1400,
      episode: { number: 2 },
    }),
    {
      episodeNumber: 3,
      label: "Assistir ep. 3",
    },
  );
});

test("resolveAnimeWatchCta falls back to first episode when last episode is completed", () => {
  assert.deepEqual(
    resolveAnimeWatchCta([1, 2, 3], {
      completed: true,
      progress: 1400,
      episode: { number: 3 },
    }),
    {
      episodeNumber: 1,
      label: "Assistir ep. 1",
    },
  );
});

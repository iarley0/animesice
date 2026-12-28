import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EPISODE_BAND_SIZE,
  buildEpisodeBands,
  findBandIndexForEpisode,
  getEpisodeProgressState,
  sortEpisodes,
} from "../src/lib/episode-grid.ts";

function makeEpisodes(count) {
  return Array.from({ length: count }, (_, i) => ({ number: i + 1 }));
}

// Band threshold: <= 50 produces a single band
const fifty = makeEpisodes(50);
const fiftyBands = buildEpisodeBands(fifty);
assert.equal(EPISODE_BAND_SIZE, 50);
assert.equal(fiftyBands.length, 1);
assert.equal(fiftyBands[0].episodes.length, 50);

// Band threshold: > 50 splits into 50-episode bands
const fiftyOne = makeEpisodes(51);
const fiftyOneBands = buildEpisodeBands(fiftyOne);
assert.equal(fiftyOneBands.length, 2);
assert.equal(fiftyOneBands[0].episodes.length, 50);
assert.equal(fiftyOneBands[1].episodes.length, 1);
assert.equal(fiftyOneBands[0].label, "1–50");
assert.equal(fiftyOneBands[1].label, "51");

// 1000+ anime: every band capped at <= 50 items
const large = makeEpisodes(1120);
const largeBands = buildEpisodeBands(large);
assert.equal(largeBands.length, 23);
assert.ok(largeBands.every((band) => band.episodes.length <= 50));

// Numeric jump selects the right band
assert.equal(findBandIndexForEpisode(largeBands, "1"), 0);
assert.equal(findBandIndexForEpisode(largeBands, "51"), 1);
assert.equal(findBandIndexForEpisode(largeBands, "1050"), 20);
assert.equal(findBandIndexForEpisode(largeBands, "9999"), -1);
assert.equal(findBandIndexForEpisode(largeBands, "abc"), -1);

// Ascending / descending order
const desc = sortEpisodes(makeEpisodes(120), "desc");
assert.equal(desc[0].number, 120);
assert.equal(desc[desc.length - 1].number, 1);
const descBands = buildEpisodeBands(desc);
assert.equal(descBands[0].label, "120–71");
assert.equal(findBandIndexForEpisode(descBands, "120"), 0);
assert.equal(findBandIndexForEpisode(descBands, "1"), 2);

// Progress states
assert.deepEqual(getEpisodeProgressState(undefined), { status: "neutral" });
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 1,
    progress: 0,
    duration: 1400,
    completed: false,
  }),
  { status: "neutral" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 2,
    progress: 1300,
    duration: 1400,
    completed: true,
  }),
  { status: "completed" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 3,
    progress: 720,
    duration: 1440,
    completed: false,
  }),
  { status: "in-progress", percent: 50, minutesLabel: "12 min" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 4,
    progress: 45,
    duration: null,
    completed: false,
  }),
  { status: "in-progress", percent: null, minutesLabel: "< 1 min" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 5,
    progress: 300,
    duration: 0,
    completed: false,
  }),
  { status: "in-progress", percent: null, minutesLabel: "5 min" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 6,
    progress: 300,
    duration: -10,
    completed: false,
  }),
  { status: "in-progress", percent: null, minutesLabel: "5 min" },
);
assert.deepEqual(
  getEpisodeProgressState({
    episodeNumber: 7,
    progress: 1600,
    duration: 1400,
    completed: false,
  }),
  { status: "in-progress", percent: 100, minutesLabel: "26 min" },
);

// Episode number 0 (special/prologue)
const withZero = buildEpisodeBands([{ number: 0 }, { number: 1 }]);
assert.equal(withZero[0].label, "0–1");
assert.equal(findBandIndexForEpisode(withZero, "0"), 0);

// Verify misleading "Ver todos" link is removed from anime detail page
const pageSource = readFileSync(
  new URL("../app/(app)/animes/[slug]/page.tsx", import.meta.url),
  "utf8",
);
assert.equal(pageSource.includes("Ver todos"), false);
assert.equal(
  pageSource.includes("<EpisodeGrid key={slug} slug={slug} episodes={episodes} />"),
  true,
);

console.log("check-episode-grid: PASS");

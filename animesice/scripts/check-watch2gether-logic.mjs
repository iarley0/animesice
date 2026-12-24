import assert from "node:assert/strict";
import {
  buildRoomShareUrl,
  extractAnimeSlug,
  formatPlaybackTime,
  normalizeRoomStatus,
  parseInitialQueue,
  reorderQueueIds,
  roomStatusLabel,
} from "../src/lib/watch2gether.ts";

assert.equal(formatPlaybackTime(0), "00:00");
assert.equal(formatPlaybackTime(125), "02:05");
assert.equal(formatPlaybackTime(3661), "1:01:01");

assert.equal(roomStatusLabel("SCHEDULED"), "Agendada");
assert.equal(roomStatusLabel("LIVE"), "Ao vivo");
assert.equal(roomStatusLabel("ENDED"), "Encerrada");
assert.equal(normalizeRoomStatus("Agendada"), "SCHEDULED");

assert.deepEqual(parseInitialQueue("2, 3, 1, 3, abc, 4", 1), [2, 3, 4]);
assert.equal(
  extractAnimeSlug("https://animesice.com/animes/frieren/1"),
  "frieren",
);
assert.equal(extractAnimeSlug("solo-leveling"), "solo-leveling");

const fakeItems = [
  { id: "a" },
  { id: "b" },
  { id: "c" },
];
assert.deepEqual(reorderQueueIds(fakeItems, 2, 1), ["a", "c", "b"]);
assert.equal(reorderQueueIds(fakeItems, 0, -1), null);
assert.equal(reorderQueueIds(fakeItems, 1, 1), null);

assert.equal(
  buildRoomShareUrl("https://animesice.com", "abc", "tok.sig"),
  "https://animesice.com/sala/abc?invite=tok.sig",
);
assert.equal(
  buildRoomShareUrl("https://animesice.com", "abc"),
  "https://animesice.com/sala/abc",
);

console.log("watch2gether logic checks passed");

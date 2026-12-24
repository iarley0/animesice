import assert from "node:assert/strict";
import {
  buildRoomShareUrl,
  extractAnimeSlug,
  formatPlaybackTime,
  normalizeRoomStatus,
  parseInitialQueue,
  reorderQueueIds,
  resolveRoomResumeAtSec,
  roomStatusLabel,
  shouldApplyJoinedResume,
  stripResumeQueryParam,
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

assert.equal(
  resolveRoomResumeAtSec({
    urlResumeSec: 95.8,
    roomEpisodeNumber: 2,
    resume: { episodeNumber: 1, progressSec: 300 },
  }),
  95,
);
assert.equal(
  resolveRoomResumeAtSec({
    urlResumeSec: Number.NaN,
    roomEpisodeNumber: 2,
    resume: { episodeNumber: 2, progressSec: 120.4 },
  }),
  120,
);
assert.equal(
  resolveRoomResumeAtSec({
    urlResumeSec: 0,
    roomEpisodeNumber: 2,
    resume: { episodeNumber: 1, progressSec: 300 },
  }),
  0,
);

assert.equal(
  stripResumeQueryParam("https://animesice.com/sala/abc?invite=tok&t=120#chat"),
  "https://animesice.com/sala/abc?invite=tok#chat",
);
assert.equal(
  stripResumeQueryParam("https://animesice.com/sala/abc?t=120"),
  "https://animesice.com/sala/abc",
);
assert.equal(
  stripResumeQueryParam("https://animesice.com/sala/abc?invite=tok"),
  "https://animesice.com/sala/abc?invite=tok",
);

assert.equal(
  shouldApplyJoinedResume({
    joinedEpisodeNumber: 2,
    joinedResumeAtSec: 300,
    currentEpisodeNumber: 2,
    initialResumeEpisodeNumber: 1,
    episodeAdvanced: false,
  }),
  false,
);
assert.equal(
  shouldApplyJoinedResume({
    joinedEpisodeNumber: 2,
    joinedResumeEpisodeNumber: 2,
    joinedResumeAtSec: 45,
    currentEpisodeNumber: 2,
    initialResumeEpisodeNumber: 1,
    episodeAdvanced: false,
  }),
  true,
);
assert.equal(
  shouldApplyJoinedResume({
    joinedEpisodeNumber: 2,
    joinedResumeAtSec: 45,
    currentEpisodeNumber: 2,
    initialResumeEpisodeNumber: 2,
    episodeAdvanced: false,
  }),
  true,
);
assert.equal(
  shouldApplyJoinedResume({
    joinedEpisodeNumber: 2,
    joinedResumeAtSec: 45,
    currentEpisodeNumber: 2,
    initialResumeEpisodeNumber: 2,
    episodeAdvanced: true,
  }),
  false,
);

console.log("watch2gether logic checks passed");

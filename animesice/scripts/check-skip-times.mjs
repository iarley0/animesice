import assert from "node:assert/strict";
import {
  handleSkipTimesRequest as GET,
  resetSkipTimesCachesForTest,
} from "../src/lib/skip-times-server.ts";
import {
  findActiveSkipSegment,
  normalizeSkipSegments,
  skipSegmentLabel,
  skipTargetTime,
} from "../src/lib/skip-times.ts";

const HIT_CACHE =
  "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
const EMPTY_CACHE =
  "public, max-age=600, s-maxage=900, stale-while-revalidate=3600";

const request = (params, headers = {}) =>
  GET(new Request(`http://localhost/api/skip-times?${params}`, { headers }));

const calls = [];
const installFetchMock = (impl) => {
  calls.length = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return impl(url, init);
  };
};

// 1. Parameter validation (400 no-store, 0 upstream fetches)
resetSkipTimesCachesForTest();
installFetchMock(async () => Response.json({}));
for (const invalid of [
  "episode=1&duration=1440",
  "malId=20&anilistId=123&episode=1&duration=1440",
  "malId=&anilistId=123&episode=1&duration=1440",
  "malId=20&anilistId=abc&episode=1&duration=1440",
  "malId=0&episode=1&duration=1440",
  "malId=1.1&episode=1&duration=1440",
  "malId=1&malId=2&episode=1&duration=1440",
  "malId=2147483648&episode=1&duration=1440",
  "anilistId=abc&episode=1&duration=1440",
  "malId=20&duration=1440",
  "malId=20&episode=0&duration=1440",
  "malId=20&episode=100001&duration=1440",
  "malId=20&episode=1",
  "malId=20&episode=1&duration=0",
  "malId=20&episode=1&duration=86401",
]) {
  const res = await request(invalid);
  assert.equal(res.status, 400, `expected 400 for ${invalid}`);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
}
assert.equal(calls.length, 0);

// 2. anilistId lookup + interval sanitization, sorting & deduping
resetSkipTimesCachesForTest();
installFetchMock(async (url) => {
  if (url === "https://graphql.anilist.co") {
    return Response.json({ data: { Media: { idMal: 20 } } });
  }
  return Response.json({
    found: true,
    results: [
      { skipType: "ed", interval: { startTime: 1290, endTime: 1380 } },
      { skipType: "op", interval: { startTime: 0, endTime: 90.5 } },
      { skipType: "op", interval: { startTime: 30, endTime: 110 } },
      { skipType: "recap", interval: { startTime: 100, endTime: 200 } },
      { skipType: "op", interval: { startTime: -1, endTime: 99 } },
      { skipType: "ed", interval: { startTime: 1200, endTime: 1441 } },
      { skipType: "op", interval: { startTime: 42, endTime: 42 } },
      { skipType: "op", interval: { startTime: "0", endTime: 91 } },
      null,
    ],
  });
});

const anilistRes = await request("anilistId=123&episode=7&duration=1440");
assert.equal(anilistRes.status, 200);
assert.equal(anilistRes.headers.get("Cache-Control"), HIT_CACHE);
assert.equal(calls.length, 2);
assert.equal(calls[0].url, "https://graphql.anilist.co");
assert.equal(calls[0].init.method, "POST");
assert.equal(calls[0].init.headers["Content-Type"], "application/json");
assert.equal(calls[0].init.cache, "no-store");
assert.ok(calls[0].init.signal instanceof AbortSignal);
assert.deepEqual(JSON.parse(calls[0].init.body).variables, { id: 123 });
assert.equal(
  calls[1].url,
  "https://api.aniskip.com/v2/skip-times/20/7?types=op&types=ed&episodeLength=1440",
);
assert.equal(calls[1].init.cache, "no-store");
assert.ok(calls[1].init.signal instanceof AbortSignal);
assert.deepEqual(await anilistRes.json(), [
  { type: "op", start: 0, end: 90.5 },
  { type: "ed", start: 1290, end: 1380 },
]);

// Repeat call hits in-memory skipTimes + malId caches (0 extra fetches)
const cachedHitRes = await request("anilistId=123&episode=7&duration=1440");
assert.equal(cachedHitRes.status, 200);
assert.equal(cachedHitRes.headers.get("Cache-Control"), HIT_CACHE);
assert.equal(calls.length, 2);

// 3. Direct malId skips AniList
resetSkipTimesCachesForTest();
installFetchMock(async () =>
  Response.json({
    found: true,
    results: [{ skipType: "op", interval: { startTime: 5, endTime: 95 } }],
  }),
);
const malRes = await request("malId=20&episode=7&duration=1440");
assert.equal(malRes.status, 200);
assert.equal(malRes.headers.get("Cache-Control"), HIT_CACHE);
assert.deepEqual(
  calls.map((c) => c.url),
  ["https://api.aniskip.com/v2/skip-times/20/7?types=op&types=ed&episodeLength=1440"],
);
assert.deepEqual(await malRes.json(), [{ type: "op", start: 5, end: 95 }]);

// 4. AniList confirmed idMal: null -> EMPTY_CACHE and cached
resetSkipTimesCachesForTest();
installFetchMock(async () => Response.json({ data: { Media: { idMal: null } } }));
const missingMalRes1 = await request("anilistId=456&episode=1&duration=1440");
assert.equal(missingMalRes1.status, 200);
assert.equal(missingMalRes1.headers.get("Cache-Control"), EMPTY_CACHE);
assert.deepEqual(await missingMalRes1.json(), []);
const missingMalRes2 = await request("anilistId=456&episode=1&duration=1440");
assert.equal(missingMalRes2.status, 200);
assert.equal(calls.length, 1);

// 5. AniList HTTP-200 GraphQL errors -> NO_STORE and NOT cached
resetSkipTimesCachesForTest();
let anilistAttempts = 0;
installFetchMock(async (url) => {
  if (url === "https://graphql.anilist.co") {
    anilistAttempts += 1;
    if (anilistAttempts === 1) {
      return Response.json({ errors: [{ message: "rate limit" }], data: null });
    }
    return Response.json({ data: { Media: { idMal: 20 } } });
  }
  return Response.json({
    found: true,
    results: [{ skipType: "op", interval: { startTime: 0, endTime: 90 } }],
  });
});
const gqlErrRes = await request("anilistId=789&episode=1&duration=1440");
assert.equal(gqlErrRes.status, 200);
assert.equal(gqlErrRes.headers.get("Cache-Control"), "no-store");
assert.deepEqual(await gqlErrRes.json(), []);
const gqlRecoveredRes = await request("anilistId=789&episode=1&duration=1440");
assert.equal(gqlRecoveredRes.status, 200);
assert.equal(gqlRecoveredRes.headers.get("Cache-Control"), HIT_CACHE);
assert.deepEqual(await gqlRecoveredRes.json(), [{ type: "op", start: 0, end: 90 }]);

// 6. AniSkip 404 -> EMPTY_CACHE and negative-cached; found: false -> EMPTY_CACHE
resetSkipTimesCachesForTest();
installFetchMock(async () => new Response(null, { status: 404 }));
const notFound1 = await request("malId=20&episode=8&duration=1440");
assert.equal(notFound1.status, 200);
assert.equal(notFound1.headers.get("Cache-Control"), EMPTY_CACHE);
assert.deepEqual(await notFound1.json(), []);
const notFound2 = await request("malId=20&episode=8&duration=1440");
assert.equal(notFound2.status, 200);
assert.equal(calls.length, 1);

resetSkipTimesCachesForTest();
installFetchMock(async () => Response.json({ found: false, results: [] }));
const foundFalseRes = await request("malId=20&episode=9&duration=1440");
assert.equal(foundFalseRes.status, 200);
assert.equal(foundFalseRes.headers.get("Cache-Control"), EMPTY_CACHE);
assert.deepEqual(await foundFalseRes.json(), []);

// 7. AniSkip 500, invalid JSON, network error -> NO_STORE and NOT cached
for (const mode of ["500", "bad-json", "throw"]) {
  resetSkipTimesCachesForTest();
  let attempt = 0;
  installFetchMock(async () => {
    attempt += 1;
    if (attempt === 1) {
      if (mode === "500") return new Response("err", { status: 500 });
      if (mode === "bad-json") {
        return new Response("not json", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error("offline");
    }
    return Response.json({
      found: true,
      results: [{ skipType: "ed", interval: { startTime: 10, endTime: 20 } }],
    });
  });
  const failRes = await request("malId=20&episode=10&duration=1440");
  assert.equal(failRes.status, 200);
  assert.equal(failRes.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await failRes.json(), []);
  const retryRes = await request("malId=20&episode=10&duration=1440");
  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.headers.get("Cache-Control"), HIT_CACHE);
  assert.deepEqual(await retryRes.json(), [{ type: "ed", start: 10, end: 20 }]);
}

// 8. Rate limit returns 429 no-store after 60 requests from same IP
resetSkipTimesCachesForTest();
installFetchMock(async () => new Response(null, { status: 404 }));
for (let i = 1; i <= 60; i += 1) {
  const res = await request(`malId=20&episode=${i}&duration=1440`, {
    "x-forwarded-for": "198.51.100.10",
  });
  assert.equal(res.status, 200);
}
const limitedRes = await request("malId=20&episode=61&duration=1440", {
  "x-forwarded-for": "198.51.100.10",
});
assert.equal(limitedRes.status, 429);
assert.equal(limitedRes.headers.get("Cache-Control"), "no-store");

// 9. Client pure helpers
const segments = normalizeSkipSegments([
  { type: "ed", start: 2, end: 3 },
  { type: "op", start: 0, end: 1.25 },
  { type: "op", start: 0.5, end: 1.5 },
  { type: "recap", start: 1, end: 2 },
]);
assert.deepEqual(segments, [
  { type: "op", start: 0, end: 1.25 },
  { type: "ed", start: 2, end: 3 },
]);
assert.deepEqual(findActiveSkipSegment(segments, 0), {
  type: "op",
  start: 0,
  end: 1.25,
});
assert.equal(findActiveSkipSegment(segments, 1.25), null);
assert.deepEqual(findActiveSkipSegment(segments, 2), {
  type: "ed",
  start: 2,
  end: 3,
});
assert.equal(skipTargetTime({ type: "op", start: 0, end: 1.25 }, 3.666667), 1.25);
assert.ok(skipTargetTime({ type: "ed", start: 2, end: 3.9 }, 3.666667) < 3.666667);
assert.equal(skipSegmentLabel("op"), "Pular abertura");
assert.equal(skipSegmentLabel("ed"), "Pular encerramento");

console.log("All skip-times checks passed successfully!");

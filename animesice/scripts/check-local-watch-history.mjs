import assert from "node:assert/strict";
import {
  LOCAL_WATCH_HISTORY_KEY,
  MAX_LOCAL_WATCH_HISTORY,
  clearLocalWatchHistory,
  getLocalEpisodeProgress,
  listLocalContinueWatching,
  readLocalWatchHistory,
  removeLocalWatchHistory,
  syncLocalWatchHistoryToServer,
  toContinueWatchingItem,
  upsertLocalWatchHistory,
} from "../src/lib/local-watch-history.ts";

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

// 1. Upsert, normalization, ordering (desc), and deduplication by slug:episodeNumber
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "frieren",
      title: "Sousou no Frieren",
      coverImage: "https://cdn.example/frieren-cover.jpg",
      thumbnailUrl: "https://cdn.example/frieren-ep1.jpg",
      episodeNumber: 1,
      progress: 120.9,
      duration: 1440.7,
      completed: false,
      updatedAt: "2026-01-01T10:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "dandadan",
      title: "Dan Da Dan",
      coverImage: "https://cdn.example/dandadan.jpg",
      thumbnailUrl: null,
      episodeNumber: 2,
      progress: 9999, // clamped to floor(duration)
      duration: 1400.9,
      completed: false,
      updatedAt: "2026-01-01T11:00:00.000Z",
    },
    storage,
  );
  // Older update for same slug:episodeNumber must NOT overwrite newer one
  upsertLocalWatchHistory(
    {
      slug: "frieren",
      title: "Sousou no Frieren",
      episodeNumber: 1,
      progress: 30,
      duration: 1440,
      completed: false,
      updatedAt: "2026-01-01T09:00:00.000Z",
    },
    storage,
  );
  // Newer update for same slug:episodeNumber replaces previous entry
  const afterUpdate = upsertLocalWatchHistory(
    {
      slug: "frieren",
      title: "Sousou no Frieren",
      coverImage: "https://cdn.example/frieren-cover.jpg",
      thumbnailUrl: null,
      episodeNumber: 1,
      progress: 600,
      duration: 1440,
      completed: false,
      updatedAt: "2026-01-01T12:00:00.000Z",
    },
    storage,
  );

  assert.equal(afterUpdate.length, 2);
  assert.equal(afterUpdate[0].slug, "frieren");
  assert.equal(afterUpdate[0].progress, 600);
  assert.equal(afterUpdate[0].duration, 1440);
  assert.equal(afterUpdate[1].slug, "dandadan");
  assert.equal(afterUpdate[1].progress, 1400);
  assert.equal(afterUpdate[1].duration, 1400);

  // getLocalEpisodeProgress
  assert.equal(getLocalEpisodeProgress("frieren", 1, storage)?.progress, 600);
  assert.equal(getLocalEpisodeProgress("frieren", 99, storage), null);

  // toContinueWatchingItem uses coverImage fallback when thumbnailUrl is null
  const adapted = toContinueWatchingItem(afterUpdate[0]);
  assert.equal(adapted.episodeId, "local:frieren:1");
  assert.equal(adapted.episode.id, "local:frieren:1");
  assert.equal(adapted.episode.number, 1);
  assert.equal(adapted.episode.thumbnailUrl, "https://cdn.example/frieren-cover.jpg");
  assert.equal(adapted.anime.coverImage, "https://cdn.example/frieren-cover.jpg");
  assert.equal(adapted.anime.slug, "frieren");
  assert.equal(adapted.anime.title, "Sousou no Frieren");
  assert.equal(adapted.progress, 600);
  assert.equal(adapted.duration, 1440);
  assert.equal(adapted.watchedAt, "2026-01-01T12:00:00.000Z");
  assert.equal(adapted.completed, false);
}

// 2. Maximum limit of 12 entries (keeps the 12 most recent)
{
  const storage = createMemoryStorage();
  for (let i = 1; i <= 15; i += 1) {
    const minute = String(i).padStart(2, "0");
    upsertLocalWatchHistory(
      {
        slug: `anime-${i}`,
        title: `Anime ${i}`,
        episodeNumber: 1,
        progress: i * 10,
        duration: 1440,
        completed: false,
        updatedAt: `2026-01-01T12:${minute}:00.000Z`,
      },
      storage,
    );
  }
  const entries = readLocalWatchHistory(storage);
  assert.equal(entries.length, MAX_LOCAL_WATCH_HISTORY);
  assert.equal(entries[0].slug, "anime-15");
  assert.equal(entries[11].slug, "anime-4");
}

// 3. Resilience against corrupted JSON and invalid entries
{
  const storage = createMemoryStorage();
  storage.setItem(LOCAL_WATCH_HISTORY_KEY, "{not valid json");
  assert.deepEqual(readLocalWatchHistory(storage), []);

  storage.setItem(LOCAL_WATCH_HISTORY_KEY, JSON.stringify({ slug: "wrong-root" }));
  assert.deepEqual(readLocalWatchHistory(storage), []);

  storage.setItem(
    LOCAL_WATCH_HISTORY_KEY,
    JSON.stringify([
      null,
      "string",
      { slug: "", episodeNumber: 1, progress: 10, duration: 100, updatedAt: "2026-01-01T00:00:00.000Z" },
      { slug: "bad-ep-0", episodeNumber: 0, progress: 10, duration: 100, updatedAt: "2026-01-01T00:00:00.000Z" },
      { slug: "bad-ep-float", episodeNumber: 1.5, progress: 10, duration: 100, updatedAt: "2026-01-01T00:00:00.000Z" },
      { slug: "bad-prog-neg", episodeNumber: 1, progress: -5, duration: 100, updatedAt: "2026-01-01T00:00:00.000Z" },
      { slug: "bad-dur-zero", episodeNumber: 1, progress: 0, duration: 0, updatedAt: "2026-01-01T00:00:00.000Z" },
      { slug: "bad-date", episodeNumber: 1, progress: 10, duration: 100, updatedAt: "invalid-date" },
      {
        slug: "valid-anime",
        title: "Valid Anime",
        episodeNumber: 3,
        progress: 500,
        duration: 300, // clamped to 300
        completed: false,
        updatedAt: "2026-02-01T00:00:00.000Z",
      },
    ]),
  );
  const parsed = readLocalWatchHistory(storage);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].slug, "valid-anime");
  assert.equal(parsed[0].progress, 300);
}

// 4. listLocalContinueWatching filters completed and progress === 0
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "completed-show",
      title: "Completed",
      episodeNumber: 1,
      progress: 1440,
      duration: 1440,
      completed: true,
      updatedAt: "2026-01-01T15:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "zero-progress",
      title: "Zero",
      episodeNumber: 1,
      progress: 0,
      duration: 1440,
      completed: false,
      updatedAt: "2026-01-01T14:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "in-progress",
      title: "In Progress",
      episodeNumber: 4,
      progress: 300,
      duration: 1440,
      completed: false,
      updatedAt: "2026-01-01T13:00:00.000Z",
    },
    storage,
  );

  const list = listLocalContinueWatching(storage);
  assert.equal(list.length, 1);
  assert.equal(list[0].slug, "in-progress");
}

// 5. removeLocalWatchHistory and clearLocalWatchHistory
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "a",
      title: "A",
      episodeNumber: 1,
      progress: 100,
      duration: 1000,
      updatedAt: "2026-01-01T10:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "b",
      title: "B",
      episodeNumber: 2,
      progress: 200,
      duration: 1000,
      updatedAt: "2026-01-01T11:00:00.000Z",
    },
    storage,
  );
  const remaining = removeLocalWatchHistory("a", 1, storage);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].slug, "b");
  assert.equal(readLocalWatchHistory(storage).length, 1);

  clearLocalWatchHistory(storage);
  assert.equal(storage.getItem(LOCAL_WATCH_HISTORY_KEY), null);
  assert.deepEqual(readLocalWatchHistory(storage), []);
}

// 6. syncLocalWatchHistoryToServer: empty storage
{
  const storage = createMemoryStorage();
  let calls = 0;
  const result = await syncLocalWatchHistoryToServer(async () => {
    calls += 1;
  }, storage);
  assert.deepEqual(result, { synced: 0, failed: 0 });
  assert.equal(calls, 0);
}

// 7. syncLocalWatchHistoryToServer: oldest-to-newest order + full clear on success
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "newest",
      title: "Newest",
      episodeNumber: 3,
      progress: 300,
      duration: 1000,
      completed: false,
      updatedAt: "2026-01-03T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "oldest",
      title: "Oldest",
      episodeNumber: 1,
      progress: 100,
      duration: 1000,
      completed: true,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "middle",
      title: "Middle",
      episodeNumber: 2,
      progress: 200,
      duration: 1000,
      completed: false,
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    storage,
  );

  const sent = [];
  const result = await syncLocalWatchHistoryToServer(
    async (slug, episodeNumber, progress, duration, completed) => {
      sent.push({ slug, episodeNumber, progress, duration, completed });
    },
    storage,
  );
  assert.deepEqual(result, { synced: 3, failed: 0 });
  assert.deepEqual(
    sent.map((x) => x.slug),
    ["oldest", "middle", "newest"],
  );
  assert.deepEqual(sent[0], {
    slug: "oldest",
    episodeNumber: 1,
    progress: 100,
    duration: 1000,
    completed: true,
  });
  assert.equal(storage.getItem(LOCAL_WATCH_HISTORY_KEY), null);
}

// 8. syncLocalWatchHistoryToServer: partial failure keeps ONLY transient failures, discards 404
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "ok-item",
      title: "OK",
      episodeNumber: 1,
      progress: 100,
      duration: 1000,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "transient-fail",
      title: "Transient",
      episodeNumber: 1,
      progress: 200,
      duration: 1000,
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "server-500",
      title: "Server 500",
      episodeNumber: 1,
      progress: 300,
      duration: 1000,
      updatedAt: "2026-01-03T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "removed-404",
      title: "Removed",
      episodeNumber: 1,
      progress: 400,
      duration: 1000,
      updatedAt: "2026-01-04T00:00:00.000Z",
    },
    storage,
  );

  const result = await syncLocalWatchHistoryToServer(async (slug) => {
    if (slug === "transient-fail") throw new Error("network down");
    if (slug === "server-500") {
      const err = new Error("internal error");
      err.statusCode = 500;
      throw err;
    }
    if (slug === "removed-404") {
      const err = new Error("not found");
      err.statusCode = 404;
      throw err;
    }
  }, storage);

  assert.deepEqual(result, { synced: 1, failed: 3 });
  assert.deepEqual(
    readLocalWatchHistory(storage).map((e) => e.slug),
    ["server-500", "transient-fail"],
  );
}

// 9. syncLocalWatchHistoryToServer: concurrent calls share singleton promise
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "singleton-test",
      title: "Singleton",
      episodeNumber: 1,
      progress: 50,
      duration: 1000,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    storage,
  );

  let calls = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });

  const fn = async () => {
    calls += 1;
    await gate;
  };

  const p1 = syncLocalWatchHistoryToServer(fn, storage);
  const p2 = syncLocalWatchHistoryToServer(fn, storage);
  assert.equal(p1, p2);
  release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(calls, 1);
  assert.deepEqual(r1, { synced: 1, failed: 0 });
  assert.deepEqual(r2, { synced: 1, failed: 0 });
  assert.equal(storage.getItem(LOCAL_WATCH_HISTORY_KEY), null);
}

// 10. slug validation rejects path traversal and invalid characters
{
  const storage = createMemoryStorage();
  const invalidSlugs = ["", "   ", "../evil", "a/b", "foo?bar=1", "foo#baz", "bad slug"];
  for (const slug of invalidSlugs) {
    upsertLocalWatchHistory(
      {
        slug,
        title: "Invalid",
        episodeNumber: 1,
        progress: 10,
        duration: 100,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      storage,
    );
  }
  assert.deepEqual(readLocalWatchHistory(storage), []);

  // Raw poisoned JSON in localStorage must also be dropped on read
  storage.setItem(
    LOCAL_WATCH_HISTORY_KEY,
    JSON.stringify([
      {
        slug: "../admin/delete",
        title: "Evil",
        coverImage: null,
        thumbnailUrl: null,
        episodeNumber: 1,
        progress: 10,
        duration: 100,
        completed: false,
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
      {
        slug: "valid-slug-1",
        title: "Valid",
        coverImage: null,
        thumbnailUrl: null,
        episodeNumber: 2,
        progress: 30,
        duration: 100,
        completed: false,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]),
  );
  assert.deepEqual(
    readLocalWatchHistory(storage).map((e) => e.slug),
    ["valid-slug-1"],
  );
}

// 11. syncLocalWatchHistoryToServer stops early on 401/403 preserving remaining entries
{
  const storage = createMemoryStorage();
  upsertLocalWatchHistory(
    {
      slug: "first-ok",
      title: "First",
      episodeNumber: 1,
      progress: 10,
      duration: 100,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "auth-fail",
      title: "Auth",
      episodeNumber: 1,
      progress: 20,
      duration: 100,
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    storage,
  );
  upsertLocalWatchHistory(
    {
      slug: "never-sent",
      title: "Never",
      episodeNumber: 1,
      progress: 30,
      duration: 100,
      updatedAt: "2026-01-03T00:00:00.000Z",
    },
    storage,
  );

  const calls = [];
  const res = await syncLocalWatchHistoryToServer(async (slug, _ep, _p, _d, completed) => {
    calls.push({ slug, completed });
    if (slug === "auth-fail") {
      const err = new Error("unauthorized");
      err.statusCode = 401;
      throw err;
    }
  }, storage);

  assert.deepEqual(res, { synced: 1, failed: 1 });
  assert.deepEqual(calls, [
    { slug: "first-ok", completed: undefined },
    { slug: "auth-fail", completed: undefined },
  ]);
  assert.deepEqual(
    readLocalWatchHistory(storage).map((e) => e.slug),
    ["never-sent", "auth-fail"],
  );
}

console.log("check-local-watch-history: all assertions passed");

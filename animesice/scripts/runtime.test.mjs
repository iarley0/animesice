import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { firstParam } from "../src/runtime/page.ts";
import { isOptimizableImageUrl, isValidRemoteUrl, optimizedImageSrc, safeImageSrc } from "../src/lib/url.ts";

test("firstParam normalizes string, array and undefined search params", () => {
  assert.equal(firstParam(undefined), undefined);
  assert.equal(firstParam("naruto"), "naruto");
  assert.equal(firstParam(["one", "two"]), "one");
});

test("URL and image safety helpers enforce scheme and host allowlists", () => {
  assert.equal(isValidRemoteUrl("https://cdn.myanimelist.net/images/anime/1/1l.jpg"), true);
  assert.equal(isValidRemoteUrl("/images/logo.png"), true);
  assert.equal(isValidRemoteUrl("javascript:alert(1)"), false);
  assert.equal(isValidRemoteUrl("data:text/html,<script>"), false);

  assert.equal(isOptimizableImageUrl("https://uploads.mangadex.org/covers/a/b.jpg"), true);
  assert.equal(isOptimizableImageUrl("https://127.0.0.1/test.png"), false);
  assert.equal(isOptimizableImageUrl("http://cdn.myanimelist.net/a.jpg"), false);
  assert.equal(
    optimizedImageSrc("/images/logo.png", 384, 80),
    "/api/image?url=%2Fimages%2Flogo.png&w=384&q=80",
  );
  assert.equal(
    safeImageSrc("https://i.meusanimes.blog/wp-content/uploads/2026/a.jpg", "frieren", 2),
    "/api/anime-cover/frieren?source=https%3A%2F%2Fi.meusanimes.blog%2Fwp-content%2Fuploads%2F2026%2Fa.jpg&episode=2",
  );
});

test("RustJX build emits route manifest, head bootstrap, and ESM chunks", () => {
  assert.equal(existsSync("dist/routes.rs"), true);
  assert.equal(existsSync("dist/server.js"), true);
  assert.equal(existsSync("dist/client.js"), true);
  assert.equal(existsSync("dist/style.css"), true);
  assert.equal(existsSync("dist/head.html"), true);
  assert.equal(existsSync("dist/chunks-manifest.json"), true);

  const manifest = JSON.parse(readFileSync("dist/chunks-manifest.json", "utf8"));
  assert.ok(typeof manifest.entry === "string" && manifest.entry.startsWith("/chunks/entry-"));
  assert.equal(existsSync(manifest.entry.slice(1) ? `dist${manifest.entry}` : ""), true);
  for (const view of ["/", "/inicio", "/animes/{slug}", "/mangas/{slug}", "#not-found"]) {
    const viewChunks = manifest.views?.[view];
    assert.ok(Array.isArray(viewChunks) && viewChunks.length > 0, `Missing chunks manifest for ${view}`);
    for (const chunk of viewChunks) {
      assert.equal(chunk.startsWith("/chunks/"), true, `Invalid chunk path ${chunk}`);
      assert.equal(existsSync(`dist${chunk}`), true, `Chunk file missing for ${view}: ${chunk}`);
    }
  }

  const routesText = readFileSync("dist/routes.rs", "utf8");
  for (const expected of ['"/"', '"/inicio"', '"/animes"', '"/animes/{slug}"', '"/animes/{slug}/{number}"', '"/buscar"', '"/mangas/{slug}"', '"/blog/{slug}"']) {
    assert.equal(routesText.includes(expected), true, `Missing route ${expected}`);
  }

  const chunks = readdirSync("dist/chunks").filter((name) => name.endsWith(".js"));
  assert.ok(chunks.length > 10, `Expected ESM split chunks, found ${chunks.length}`);
  const entryChunk = chunks.find((name) => name.startsWith("entry-"));
  assert.ok(entryChunk, "Expected entry-*.js ESM chunk");

  const headHtml = readFileSync("dist/head.html", "utf8");
  assert.equal(headHtml.includes("ANIMESICE_CHUNK_RECOVERY_EXHAUSTED"), true);
  assert.equal(headHtml.includes(`rel="modulepreload" href="/chunks/${entryChunk}"`), true);
  assert.equal(headHtml.includes("application/ld+json"), true);
  assert.equal(headHtml.includes("animesice:monetag-last-injected"), true);
  assert.equal(headHtml.includes("animesice_adfree=1"), true);
  assert.equal(headHtml.includes("12367722"), true);
  assert.equal(headHtml.includes("https://al5sm.com/tag.min.js"), true);
});

test("site.webmanifest pins id, start_url, and scope to /", () => {
  const manifest = JSON.parse(readFileSync("public/icons/site.webmanifest", "utf8"));
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
});

test("monetag bootstrap script enforces adfree, cooldown, malformed storage guard, and zone fallback", async () => {
  const headHtml = readFileSync("dist/head.html", "utf8");
  const scripts = [...headHtml.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const monetagScript = scripts.find((s) => s.includes("animesice:monetag-last-injected"));
  assert.ok(monetagScript, "Expected monetag bootstrap script in dist/head.html");
  new Function(monetagScript);

  const runBootstrap = ({
    cookie = "",
    stored = null,
    sessionStored = null,
    throwLocalStorage = false,
    throwSessionStorage = false,
    visibilityState = "visible",
    standalone = false,
    fetchImpl = undefined,
    navigatorValue = undefined,
  } = {}) => {
    const appended = [];
    const storageMap = new Map();
    const sessionStorageMap = new Map();
    const docListeners = new Map();
    const timeoutDelays = [];
    const deferredTimeouts = [];
    const clearedTimers = new Set();
    const fetchedUrls = [];
    const abortSignals = [];
    let nextTimerId = 1;
    if (stored !== null) storageMap.set("animesice:monetag-last-injected", stored);
    if (sessionStored !== null) sessionStorageMap.set("animesice:monetag-last-injected", sessionStored);
    let loadHandler = null;
    const win = {
      __ANIMESICE_MONETAG_LOADED__: false,
      matchMedia: (q) => ({ matches: standalone && q === "(display-mode: standalone)" }),
      requestIdleCallback: (fn) => fn(),
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timeoutDelays.push(ms);
        // Do not fire the 1500ms fetch AbortController timeout synchronously before fetch runs.
        if (ms !== 1500) {
          fn();
        } else {
          deferredTimeouts.push(fn);
        }
        return id;
      },
      clearTimeout: (id) => {
        clearedTimers.add(id);
      },
      addEventListener: (type, fn) => { if (type === "load") loadHandler = fn; },
    };
    const doc = {
      cookie,
      readyState: "complete",
      visibilityState,
      referrer: "",
      getElementById: () => null,
      createElement: () => ({ dataset: {} }),
      head: { appendChild: (el) => appended.push(el) },
      documentElement: { appendChild: (el) => appended.push(el) },
      addEventListener: (type, fn) => {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      removeEventListener: (type, fn) => {
        const list = docListeners.get(type);
        if (!list) return;
        docListeners.set(type, list.filter((item) => item !== fn));
      },
    };
    const makeStore = (map, shouldThrow) => ({
      getItem: (k) => { if (shouldThrow) throw new Error("blocked"); return map.has(k) ? map.get(k) : null; },
      setItem: (k, v) => { if (shouldThrow) throw new Error("blocked"); map.set(k, v); },
    });
    const ls = makeStore(storageMap, throwLocalStorage);
    const ss = makeStore(sessionStorageMap, throwSessionStorage);
    const wrappedFetch = typeof fetchImpl === "function"
      ? (url, opts) => {
          fetchedUrls.push(url);
          abortSignals.push(Boolean(opts?.signal?.aborted));
          return fetchImpl(url, opts);
        }
      : undefined;
    new Function("window", "document", "localStorage", "sessionStorage", "console", "fetch", "navigator", monetagScript)(
      win,
      doc,
      ls,
      ss,
      { error() {} },
      wrappedFetch,
      navigatorValue,
    );
    if (loadHandler) loadHandler();
    const emitDoc = (type, event = {}) => {
      for (const fn of [...(docListeners.get(type) ?? [])]) fn(event);
    };
    return { appended, storageMap, sessionStorageMap, win, doc, emitDoc, timeoutDelays, deferredTimeouts, fetchedUrls, abortSignals, clearedTimers };
  };

  const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

  // Ad-free skips injection.
  assert.equal(runBootstrap({ cookie: "animesice_adfree=1" }).appended.length, 0);
  // Fresh visitor injects once with zone 12367722 and waits delayMs even with requestIdleCallback.
  const fresh = runBootstrap();
  assert.equal(fresh.appended.length, 1);
  assert.equal(fresh.appended[0].src, "https://al5sm.com/tag.min.js");
  assert.equal(fresh.appended[0].dataset.zone, "12367722");
  assert.ok(fresh.timeoutDelays.some((ms) => ms > 0 && ms <= 1200), `Expected delayMs timeout, got ${fresh.timeoutDelays}`);
  // Undefined navigator does not throw.
  assert.equal(runBootstrap({ standalone: false, navigatorValue: undefined }).appended.length, 1);
  // Active 120s cooldown suppresses injection.
  assert.equal(runBootstrap({ stored: String(Date.now() - 60 * 1000) }).appended.length, 0);
  // Expired 120s cooldown allows injection.
  assert.equal(runBootstrap({ stored: String(Date.now() - 125 * 1000) }).appended.length, 1);
  // Malformed cooldown resets storage and suppresses repeated pageview injection.
  const malformed = runBootstrap({ stored: "not-a-number" });
  assert.equal(malformed.appended.length, 0);
  assert.ok(Number(malformed.storageMap.get("animesice:monetag-last-injected")) > 0);
  // localStorage failure falls back to sessionStorage for cooldown persistence.
  const ssFallback = runBootstrap({ throwLocalStorage: true });
  assert.equal(ssFallback.appended.length, 1);
  const savedSs = ssFallback.sessionStorageMap.get("animesice:monetag-last-injected");
  assert.ok(Number(savedSs) > 0);
  assert.equal(runBootstrap({ throwLocalStorage: true, sessionStored: savedSs }).appended.length, 0);
  // Active cooldown in sessionStorage suppresses injection even if localStorage has an expired entry.
  assert.equal(
    runBootstrap({
      stored: String(Date.now() - 125 * 1000),
      sessionStored: String(Date.now() - 30 * 1000),
    }).appended.length,
    0,
  );
  // Both storages failing still injects once safely via in-memory guard.
  assert.equal(runBootstrap({ throwLocalStorage: true, throwSessionStorage: true }).appended.length, 1);
  // Hidden tab defers injection until visibilitychange becomes visible.
  const hidden = runBootstrap({ visibilityState: "hidden" });
  assert.equal(hidden.appended.length, 0);
  hidden.doc.visibilityState = "visible";
  hidden.emitDoc("visibilitychange");
  assert.equal(hidden.appended.length, 1);

  // Dynamic /api/settings/public fetch overrides zone, cooldown, and delayMs.
  const remoteOverride = runBootstrap({
    stored: String(Date.now() - 35 * 1000),
    fetchImpl: () =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            monetagZone: "98765432",
            monetagCooldownSeconds: 30,
            monetagDelayMs: 2400,
            monetagEnabledInStandalone: true,
          }),
      }),
  });
  await flushMicrotasks();
  assert.equal(remoteOverride.fetchedUrls.length, 1);
  assert.equal(remoteOverride.fetchedUrls[0].endsWith("/api/settings/public"), true);
  assert.deepEqual(remoteOverride.abortSignals, [false]);
  assert.equal(remoteOverride.clearedTimers.size, 1);
  assert.equal(remoteOverride.appended.length, 1);
  assert.equal(remoteOverride.appended[0].dataset.zone, "98765432");
  assert.ok(remoteOverride.timeoutDelays.some((ms) => ms > 1500 && ms <= 2400));

  // monetagEnabledInStandalone: false suppresses injection in standalone mode.
  const standaloneDisabled = runBootstrap({
    standalone: true,
    fetchImpl: () =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ monetagEnabledInStandalone: false }),
      }),
  });
  await flushMicrotasks();
  assert.equal(standaloneDisabled.appended.length, 0);

  // Invalid remote zone falls back to default 12367722.
  const badZone = runBootstrap({
    fetchImpl: () =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ monetagZone: "javascript:1" }),
      }),
  });
  await flushMicrotasks();
  assert.equal(badZone.appended.length, 1);
  assert.equal(badZone.appended[0].dataset.zone, "12367722");

  // Failed fetch falls back cleanly to defaults.
  const fetchError = runBootstrap({
    fetchImpl: () => Promise.reject(new Error("network")),
  });
  await flushMicrotasks();
  assert.equal(fetchError.appended.length, 1);
  assert.equal(fetchError.appended[0].dataset.zone, "12367722");

  // 1500ms AbortController timeout aborts a hanging fetch and falls back to defaults.
  let fetchAborted = false;
  const timedOutFetch = runBootstrap({
    fetchImpl: (_url, opts) =>
      new Promise((_resolve, reject) => {
        opts?.signal?.addEventListener("abort", () => {
          fetchAborted = true;
          reject(new Error("aborted"));
        });
      }),
  });
  assert.equal(timedOutFetch.deferredTimeouts.length, 1);
  timedOutFetch.deferredTimeouts[0]();
  await flushMicrotasks();
  assert.equal(fetchAborted, true);
  assert.equal(timedOutFetch.appended.length, 1);
  assert.equal(timedOutFetch.appended[0].dataset.zone, "12367722");
});

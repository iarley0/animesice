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

test("monetag bootstrap script enforces adfree, cooldown, malformed storage guard, and zone fallback", () => {
  const headHtml = readFileSync("dist/head.html", "utf8");
  const scripts = [...headHtml.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const monetagScript = scripts.find((s) => s.includes("animesice:monetag-last-injected"));
  assert.ok(monetagScript, "Expected monetag bootstrap script in dist/head.html");
  new Function(monetagScript);

  const runBootstrap = ({ cookie = "", stored = null, throwStorage = false } = {}) => {
    const appended = [];
    const storageMap = new Map();
    if (stored !== null) storageMap.set("animesice:monetag-last-injected", stored);
    let loadHandler = null;
    const win = {
      __ANIMESICE_MONETAG_LOADED__: false,
      requestIdleCallback: (fn) => fn(),
      setTimeout: (fn) => fn(),
      addEventListener: (type, fn) => { if (type === "load") loadHandler = fn; },
    };
    const doc = {
      cookie,
      readyState: "complete",
      getElementById: () => null,
      createElement: () => ({ dataset: {} }),
      head: { appendChild: (el) => appended.push(el) },
      documentElement: { appendChild: (el) => appended.push(el) },
    };
    const ls = {
      getItem: (k) => { if (throwStorage) throw new Error("blocked"); return storageMap.has(k) ? storageMap.get(k) : null; },
      setItem: (k, v) => { if (throwStorage) throw new Error("blocked"); storageMap.set(k, v); },
    };
    new Function("window", "document", "localStorage", "console", monetagScript)(win, doc, ls, { error() {} });
    if (loadHandler) loadHandler();
    return { appended, storageMap, win };
  };

  // Ad-free skips injection.
  assert.equal(runBootstrap({ cookie: "animesice_adfree=1" }).appended.length, 0);
  // Fresh visitor injects once with zone 12367722.
  const fresh = runBootstrap();
  assert.equal(fresh.appended.length, 1);
  assert.equal(fresh.appended[0].src, "https://al5sm.com/tag.min.js");
  assert.equal(fresh.appended[0].dataset.zone, "12367722");
  // Active cooldown suppresses injection.
  assert.equal(runBootstrap({ stored: String(Date.now()) }).appended.length, 0);
  // Expired cooldown allows injection.
  assert.equal(runBootstrap({ stored: String(Date.now() - 11 * 60 * 1000) }).appended.length, 1);
  // Malformed cooldown resets storage and suppresses repeated pageview injection.
  const malformed = runBootstrap({ stored: "not-a-number" });
  assert.equal(malformed.appended.length, 0);
  assert.ok(Number(malformed.storageMap.get("animesice:monetag-last-injected")) > 0);
  // Storage failure still injects once safely via in-memory guard.
  assert.equal(runBootstrap({ throwStorage: true }).appended.length, 1);
});

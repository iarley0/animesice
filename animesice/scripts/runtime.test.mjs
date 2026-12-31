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
  assert.equal(existsSync("dist/csp-hashes.txt"), true);
  assert.equal(headHtml.includes("animesice:monetag-last-injected"), false);
  assert.equal(headHtml.includes("https://al5sm.com/tag.min.js"), false);
});

test("site.webmanifest pins id, start_url, and scope to /", () => {
  const manifest = JSON.parse(readFileSync("public/icons/site.webmanifest", "utf8"));
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
});

test("head.html emits CSP hashes for inline bootstrap scripts and excludes Monetag", () => {
  const headHtml = readFileSync("dist/head.html", "utf8");
  const hashes = readFileSync("dist/csp-hashes.txt", "utf8").trim().split(/\s+/);
  assert.equal(hashes.length, 2);
  for (const hash of hashes) {
    assert.match(hash, /^'sha256-[A-Za-z0-9+/=]+'$/);
  }
  const scripts = [...headHtml.matchAll(/<script id="(intro-bootstrap|chunk-recovery)">([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2);
  for (const [, , code] of scripts) {
    new Function(code);
  }
  assert.equal(headHtml.includes("animesice:monetag-last-injected"), false);
});

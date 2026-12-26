import { expect, test } from "./fixtures";
import { blockAds } from "./helpers";

test("missing RustJX chunks are never cached as immutable", async ({ request }) => {
  const response = await request.get(
    `/chunks/missing-${Date.now()}.js`,
  );

  expect(response.status()).toBe(404);
  const cacheControl = response.headers()["cache-control"] ?? "";
  expect(cacheControl).not.toContain("immutable");
  expect(cacheControl).not.toContain("max-age=31536000");
});

test("site.webmanifest is not cached as immutable and pins standalone scope", async ({ request }) => {
  const response = await request.get("/icons/site.webmanifest");
  expect(response.status()).toBe(200);
  const cacheControl = response.headers()["cache-control"] ?? "";
  expect(cacheControl).not.toContain("immutable");

  const manifest = await response.json();
  expect(manifest.id).toBe("/");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(manifest.display).toBe("standalone");
});

test("chunk recovery ignores post-pagehide errors and does not redirect to / on exhaustion", async ({ page }) => {
  await blockAds(page);
  await page.goto("/calendario");
  await page.evaluate(() => {
    (window as Window & { __stay?: number }).__stay = 1;
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    window.dispatchEvent(
      new PromiseRejectionEvent("unhandledrejection", {
        promise: Promise.resolve(),
        reason: new Error("Failed to fetch dynamically imported module"),
      }),
    );
    window.dispatchEvent(new Event("animesice:chunk-error"));
  });
  await page.waitForTimeout(200);
  expect(new URL(page.url()).pathname).toBe("/calendario");
  expect(await page.evaluate(() => (window as Window & { __stay?: number }).__stay)).toBe(1);

  await page.evaluate(() => {
    sessionStorage.setItem(
      "animesice:chunk-recovery",
      JSON.stringify({ startedAt: Date.now(), attempts: 2 }),
    );
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
    window.dispatchEvent(new Event("animesice:chunk-error"));
  });
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__ANIMESICE_CHUNK_RECOVERY_EXHAUSTED__ === true,
      ),
    )
    .toBe(true);
  expect(new URL(page.url()).pathname).toBe("/calendario");
  expect(await page.evaluate(() => (window as Window & { __stay?: number }).__stay)).toBe(1);
});

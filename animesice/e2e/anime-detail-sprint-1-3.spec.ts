import { expect, test } from "./fixtures";
import { blockAds, loginAs } from "./helpers";

const SLUG = "sprint-1-3-e2e";

test.beforeEach(async ({ page }) => {
  await blockAds(page);
});

test("hydrates incomplete watch history into Continuar ep. X (mm:ss)", async ({ page }) => {
  await loginAs(page);
  await page.route("**/watch-history/continue**", (route) =>
    route.fulfill({
      json: [
        {
          episodeId: "s13-ep-3",
          progress: 125,
          duration: 1400,
          watchedAt: new Date().toISOString(),
          completed: false,
          episode: { id: "s13-ep-3", number: 3, title: null, thumbnailUrl: null, duration: null },
          anime: { id: "anime-s13", slug: SLUG, title: "Sprint 1.3 Teste" },
        },
      ],
    }),
  );

  await page.goto(`/animes/${SLUG}`);
  await expect(page.getByRole("link", { name: "Continuar ep. 3 (02:05)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar ep. 3 (02:05)" })).toHaveAttribute(
    "href",
    `/animes/${SLUG}/3`,
  );
});

test("hydrates completed ep. 6 into Assistir ep. 7 when available", async ({ page }) => {
  await loginAs(page);
  await page.route("**/watch-history/continue**", (route) =>
    route.fulfill({
      json: [
        {
          episodeId: "s13-ep-6",
          progress: 1400,
          duration: 1400,
          watchedAt: new Date().toISOString(),
          completed: true,
          episode: { id: "s13-ep-6", number: 6, title: null, thumbnailUrl: null, duration: null },
          anime: { id: "anime-s13", slug: SLUG, title: "Sprint 1.3 Teste" },
        },
      ],
    }),
  );

  await page.goto(`/animes/${SLUG}`);
  await expect(page.getByRole("link", { name: "Assistir ep. 7" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Assistir ep. 7" })).toHaveAttribute(
    "href",
    `/animes/${SLUG}/7`,
  );
});

test("keeps SSR Assistir ep. 1 fallback on empty history and 401", async ({ page }) => {
  await loginAs(page);
  await page.route("**/watch-history/continue**", (route) => route.fulfill({ json: [] }));
  await page.goto(`/animes/${SLUG}`);
  await expect(page.getByRole("link", { name: "Assistir ep. 1" })).toBeVisible();

  await page.unroute("**/watch-history/continue**");
  await page.route("**/watch-history/continue**", (route) =>
    route.fulfill({ status: 401, json: { message: "Unauthorized" } }),
  );
  await page.reload();
  await expect(page.getByRole("link", { name: "Assistir ep. 1" })).toBeVisible();
});

test("emits parseable JSON-LD and keeps secondary editorial below episode grid", async ({ page }) => {
  await page.goto(`/animes/${SLUG}`);

  // Audio counterpart selector visible for unique pair
  const audioGroup = page.getByRole("group", { name: "Selecionar áudio" });
  await expect(audioGroup).toBeVisible();
  await expect(audioGroup.getByRole("link", { name: "Dublado" })).toHaveAttribute(
    "href",
    `/animes/${SLUG}-dublado`,
  );

  // Secondary editorial details sit inside a <details> below the episode grid
  const details = page.locator("details", { hasText: "Informações e detalhes" });
  await expect(details).toBeAttached();
  const isBelowEpisodes = await page.evaluate(() => {
    const epHeading = Array.from(document.querySelectorAll("h2")).find((el) =>
      el.textContent?.includes("Episódios"),
    );
    const detailsEl = document.querySelector("details");
    if (!epHeading || !detailsEl) return false;
    return Boolean(epHeading.compareDocumentPosition(detailsEl) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(isBelowEpisodes).toBe(true);

  // Parseable TVSeries, BreadcrumbList, and FAQPage JSON-LD
  const ldTypes = await page.evaluate(() => {
    const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
    return scripts.map((s) => JSON.parse(s.textContent || "{}")["@type"]);
  });
  expect(ldTypes).toContain("TVSeries");
  expect(ldTypes).toContain("BreadcrumbList");
  expect(ldTypes).toContain("FAQPage");
});

test("hides audio selector when counterpart is null/ambiguous", async ({ page }) => {
  await page.goto("/animes/sprint-1-3-ambiguous");
  await expect(page.getByRole("group", { name: "Selecionar áudio" })).toHaveCount(0);
});

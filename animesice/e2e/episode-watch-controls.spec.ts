import { expect, test } from "./fixtures";
import { blockAds, loginAs } from "./helpers";

const SLUG = "retry-stream";

async function seedSource(page: import("@playwright/test").Page, slug = SLUG, ep = 1) {
  await page.addInitScript(
    ({ s, e }) => {
      sessionStorage.setItem(
        `src:v2:${s}:${e}`,
        JSON.stringify({
          source: { src: new URL("/icons/crystal_animation_h264.mp4", location.origin).href },
          ts: Date.now(),
        }),
      );
    },
    { s: slug, e: ep },
  );
}

test("anonymous watch page does not call protected watch-history endpoints", async ({ page }) => {
  await blockAds(page);
  await seedSource(page);
  const historyRequests: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/watch-history")) historyRequests.push(req.url());
  });

  await page.goto(`/animes/${SLUG}/1`);
  await expect(page.locator("video")).toBeVisible();
  await page.waitForTimeout(800);

  expect(historyRequests).toHaveLength(0);
});

test("progress timer survives timeupdate and toggles, and views POST is sent once", async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
  await seedSource(page);

  const progressPosts: Array<{ progress?: number; duration?: number; completed?: boolean }> = [];
  let viewsCount = 0;

  await page.route(`**/watch-history/${SLUG}/1`, (route) => {
    progressPosts.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchCredited: 0 } });
  });
  await page.route(`**/episode/${SLUG}/1/views`, (route) => {
    viewsCount += 1;
    return route.fulfill({ json: { ok: true } });
  });
  await page.route(`**/anime/${SLUG}/episodes*`, (route) =>
    route.fulfill({
      json: [
        { id: "ep-1", number: 1, title: "EP 1", views: 0 },
        { id: "ep-2", number: 2, title: "EP 2", views: 0 },
      ],
    }),
  );

  await page.clock.install();
  await page.goto(`/animes/${SLUG}/1`);
  await expect(page.getByRole("button", { name: /reprodução automática/i })).toBeVisible();

  // Allow auth idle callback to resolve user
  await page.clock.runFor(2000);
  await expect(page.getByRole("textbox", { name: "Escrever comentário" })).toBeAttached();

  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(2);

  await video.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true;
    await el.play();
  });

  // Trigger timeupdate and toggle controls mid-playback (used to tear down the 15s interval)
  await video.evaluate((el: HTMLVideoElement) => {
    el.dispatchEvent(new Event("timeupdate"));
  });
  await page.getByRole("button", { name: /reprodução automática/i }).click();
  await page.getByRole("button", { name: /reprodução automática/i }).click();
  await page.getByRole("button", { name: /modo cinema/i }).click();
  await page.getByRole("button", { name: /abrir lista de episódios/i }).click();
  await page.keyboard.press("Escape");

  // Advance clock by 15s — periodic progress save must still fire
  await page.clock.runFor(15_500);
  await expect.poll(() => progressPosts.length).toBeGreaterThanOrEqual(1);

  // Pause & resume should NOT send a second /views POST
  await video.evaluate(async (el: HTMLVideoElement) => {
    el.pause();
    await el.play();
  });
  await page.clock.runFor(500);
  await expect.poll(() => viewsCount).toBe(1);
});

test("auto-next persists, prevents countdown when off, and cancels active countdown", async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
  await seedSource(page);
  await page.route(`**/anime/${SLUG}/episodes*`, (route) =>
    route.fulfill({
      json: [
        { id: "ep-1", number: 1, title: "EP 1", views: 0 },
        { id: "ep-2", number: 2, title: "EP 2", views: 0 },
      ],
    }),
  );

  await page.goto(`/animes/${SLUG}/1`);
  const autoNextBtn = page.getByRole("button", { name: /reprodução automática/i });
  await expect(autoNextBtn).toHaveAttribute("aria-pressed", "true");

  // Turn off -> persists and prevents countdown on ended
  await autoNextBtn.click();
  await expect(autoNextBtn).toHaveAttribute("aria-pressed", "false");
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:player:auto-next")),
  ).toBe("false");

  const video = page.locator("video");
  await video.evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event("ended")));
  await expect(page.getByText(/Próximo episódio em/)).toBeHidden();

  // Turn on -> ended starts countdown -> toggling off cancels it
  await autoNextBtn.click();
  await expect(autoNextBtn).toHaveAttribute("aria-pressed", "true");
  await video.evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event("ended")));
  await expect(page.getByText(/Próximo episódio em/)).toBeVisible();
  await autoNextBtn.click();
  await expect(page.getByText(/Próximo episódio em/)).toBeHidden();
});

test("auto-skip OP does not jump while paused, skips once on play, and does not loop", async ({ page }) => {
  await blockAds(page);
  await page.addInitScript(() => {
    localStorage.setItem("animesice:player:auto-skip-op", "true");
  });
  await page.route("**/api/skip-times?*", (route) =>
    route.fulfill({
      json: [
        { type: "op", start: 0, end: 1.25 },
        { type: "ed", start: 2, end: 3 },
      ],
    }),
  );

  await page.goto("/animes/skip-segments/1");
  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(2);

  // While paused at t=0, auto-skip must NOT jump the playhead
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("currentTime", 0);

  // Once playback starts, OP is skipped automatically with a status toast
  await video.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true;
    await el.play();
  });
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThanOrEqual(1.25);
  await expect(page.getByRole("status").filter({ hasText: "Abertura pulada automaticamente" })).toBeVisible();

  // Rewinding back into OP should not trap the viewer in a skip loop
  await video.evaluate((el: HTMLVideoElement) => {
    el.pause();
    el.currentTime = 0.5;
  });
  await video.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true;
    await el.play();
  });
  await page.waitForTimeout(300);
  const afterRewind = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  expect(afterRewind).toBeLessThan(1.25);
});

test("episode drawer handles error/retry, watched state, single DOM mount, Escape, and >=44px targets", async ({
  page,
}, testInfo) => {
  await blockAds(page);
  await loginAs(page);
  await seedSource(page);

  let episodeAttempts = 0;
  await page.route(`**/anime/${SLUG}/episodes*`, (route) => {
    episodeAttempts += 1;
    if (episodeAttempts === 1) {
      return route.fulfill({ status: 500, json: { message: "boom" } });
    }
    return route.fulfill({
      json: [
        { id: "ep-1", number: 1, title: "EP 1", views: 0 },
        { id: "ep-2", number: 2, title: "EP 2", views: 0 },
        { id: "ep-3", number: 3, title: "EP 3", views: 0 },
      ],
    });
  });
  await page.route("**/watch-history?*", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            completed: true,
            anime: { slug: SLUG },
            episode: { number: 2 },
          },
        ],
      },
    }),
  );

  await page.goto(`/animes/${SLUG}/1`);
  const toggleDrawer = page.getByRole("button", { name: /abrir lista de episódios/i });
  await expect(toggleDrawer).toBeVisible();

  // Touch target checks (>= 44px)
  const cinemaBtn = page.getByRole("button", { name: /modo cinema/i });
  const lightsBtn = page.getByRole("button", { name: /apagar as luzes/i });
  const autoNextBtn = page.getByRole("button", { name: /reprodução automática/i });
  const autoSkipBtn = page.getByRole("button", { name: /avanço automático de op/i });

  for (const btn of [toggleDrawer, cinemaBtn, lightsBtn, autoNextBtn, autoSkipBtn]) {
    const box = await btn.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  // Open drawer -> error state -> retry -> loaded state
  await toggleDrawer.click();
  await expect(page.getByText("Não foi possível carregar os episódios.")).toBeVisible();
  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.locator('[aria-label="Lista de episódios"]')).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Episódio 1 (atual)" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("link", { name: "Episódio 2 (assistido)" })).toBeVisible();

  // Mobile sheet locks body scroll and renders as modal dialog
  if (testInfo.project.name === "mobile-chrome") {
    await expect(page.getByRole("dialog", { name: "Lista de episódios" })).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  }

  // Escape closes drawer and restores body scroll
  await page.keyboard.press("Escape");
  await expect(page.locator('[aria-label="Lista de episódios"]')).toHaveCount(0);
  if (testInfo.project.name === "mobile-chrome") {
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  }

  // Cinema & Lights-off persistence
  const video = page.locator("video");
  const beforeBox = await video.boundingBox();
  await cinemaBtn.click();
  await expect(page.locator('[data-cinema="true"]')).toBeVisible();
  const afterBox = await video.boundingBox();
  expect((afterBox?.height ?? 0)).toBeGreaterThanOrEqual((beforeBox?.height ?? 0));
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:watch:cinema")),
  ).toBe("true");

  await lightsBtn.click();
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:watch:lights-off")),
  ).toBe("true");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:watch:lights-off")),
  ).toBe("false");
});

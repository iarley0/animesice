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
  await expect(page.getByRole("button", { name: /auto-próximo/i })).toBeVisible();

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
  await page.getByRole("button", { name: /auto-próximo/i }).click();
  await page.getByRole("button", { name: /auto-próximo/i }).click();
  const cinemaToggle = page.getByRole("button", { name: /modo cinema/i });
  if (await cinemaToggle.isVisible()) {
    await cinemaToggle.click();
  }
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
  const autoNextBtn = page.getByRole("button", { name: /auto-próximo/i });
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

  // Reload persistence for auto-next and OP automático UI toggle
  await page.reload();
  await expect(page.getByRole("button", { name: /auto-próximo/i })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  const autoSkipBtn = page.getByRole("button", { name: /op automático/i });
  await expect(autoSkipBtn).toHaveAttribute("aria-pressed", "false");
  await autoSkipBtn.click();
  await expect(autoSkipBtn).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:player:auto-skip-op")),
  ).toBe("true");
});

test("auto-next countdown navigates EP 1 to EP 2 once without cascading to EP 3", async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
  await page.addInitScript((s) => {
    const src = new URL("/icons/crystal_animation_h264.mp4", location.origin).href;
    for (const ep of [1, 2, 3]) {
      sessionStorage.setItem(`src:v2:${s}:${ep}`, JSON.stringify({ source: { src }, ts: Date.now() }));
    }
  }, SLUG);
  await page.route(`**/anime/${SLUG}/episodes*`, (route) =>
    route.fulfill({
      json: [
        { id: "ep-1", number: 1, title: "EP 1", views: 0 },
        { id: "ep-2", number: 2, title: "EP 2", views: 0 },
        { id: "ep-3", number: 3, title: "EP 3", views: 0 },
      ],
    }),
  );

  await page.clock.install();
  await page.goto(`/animes/${SLUG}/1`);
  await expect(page.locator("video")).toBeVisible();
  await expect(page.getByText("EP 1 / 3")).toBeVisible();

  await page.locator("video").evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event("ended")));
  await expect(page.getByText(/Próximo episódio em/)).toBeVisible();

  // Advance past the 5s countdown to trigger navigation to EP 2
  await page.clock.runFor(5_500);
  await expect(page).toHaveURL(new RegExp(`/animes/${SLUG}/2$`));

  // Wait longer to confirm it does not cascade into EP 3
  await page.clock.runFor(6_000);
  await expect(page).toHaveURL(new RegExp(`/animes/${SLUG}/2$`));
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
  const lightsBtn = page.getByRole("button", { name: /apagar luzes/i });
  const autoNextBtn = page.getByRole("button", { name: /auto-próximo/i });
  const autoSkipBtn = page.getByRole("button", { name: /op automático/i });

  const visibleButtons =
    testInfo.project.name === "mobile-chrome"
      ? [toggleDrawer, lightsBtn, autoNextBtn, autoSkipBtn]
      : [toggleDrawer, cinemaBtn, lightsBtn, autoNextBtn, autoSkipBtn];
  for (const btn of visibleButtons) {
    const box = await btn.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  // Controls bar must not apply z-[70] when lights-off is disabled
  const controlsBar = lightsBtn.locator("xpath=ancestor::div[contains(@class, 'justify-between')][1]");
  await expect(controlsBar).not.toHaveClass(/z-\[70\]/);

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

  // Mobile sheet locks body scroll, renders as modal dialog, and traps Tab / Shift+Tab focus
  if (testInfo.project.name === "mobile-chrome") {
    const dialog = page.getByRole("dialog", { name: "Lista de episódios" });
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
    await page.keyboard.press("Shift+Tab");
    expect(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
  }

  // Escape closes drawer, restores body scroll, and restores focus to toggle button
  await page.keyboard.press("Escape");
  await expect(page.locator('[aria-label="Lista de episódios"]')).toHaveCount(0);
  if (testInfo.project.name === "mobile-chrome") {
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  }
  await expect(toggleDrawer).toBeFocused();

  // Completing EP 1 marks it watched immediately in the drawer
  const video = page.locator("video");
  await video.evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event("ended")));
  await toggleDrawer.click();
  await expect(page.getByRole("link", { name: "Episódio 1 (atual) (assistido)" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Cinema & Lights-off persistence + no horizontal overflow
  if (testInfo.project.name !== "mobile-chrome") {
    const beforeBox = await video.boundingBox();
    await cinemaBtn.click();
    await expect(page.locator('[data-cinema="true"]')).toBeVisible();
    const afterBox = await video.boundingBox();
    expect((afterBox?.height ?? 0)).toBeGreaterThanOrEqual((beforeBox?.height ?? 0));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(
      await page.evaluate(() => localStorage.getItem("animesice:watch:cinema")),
    ).toBe("true");
  }

  await lightsBtn.click();
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:watch:lights-off")),
  ).toBe("true");

  // Reload preserves lights-off (and cinema on desktop)
  await page.reload();
  if (testInfo.project.name !== "mobile-chrome") {
    await expect(page.locator('[data-cinema="true"]')).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /acender luzes/i })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Clicking the dimmed backdrop area outside the player exits lights-off mode
  await page
    .getByRole("button", { name: "Sair do modo luzes apagadas" })
    .click({ position: { x: 10, y: 10 } });
  expect(
    await page.evaluate(() => localStorage.getItem("animesice:watch:lights-off")),
  ).toBe("false");
});

test("auto-skip OP triggers mid-playback when entering an OP segment with start > 0", async ({ page }) => {
  await blockAds(page);
  await page.addInitScript(() => {
    localStorage.setItem("animesice:player:auto-skip-op", "true");
  });
  await page.route("**/api/skip-times?*", (route) =>
    route.fulfill({
      json: [{ type: "op", start: 0.5, end: 1.5 }],
    }),
  );

  await page.goto("/animes/skip-segments/1");
  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(2);

  await video.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true;
    await el.play();
    el.currentTime = 0.6;
    el.dispatchEvent(new Event("timeupdate"));
  });

  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThanOrEqual(1.5);
  await expect(page.getByRole("status").filter({ hasText: "Abertura pulada automaticamente" })).toBeVisible();
});

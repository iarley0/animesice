import { expect, test } from "@playwright/test";

test("runs once per session, captures the skip click, and stays gone on navigation", async ({ page }) => {
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.stack ?? error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("Failed to load resource")) {
      browserErrors.push(`console: ${message.text()} (${message.location().url})`);
    }
  });
  await page.addInitScript(() => {
    const introWindow = window as Window & { introCanvases?: HTMLCanvasElement[] };
    introWindow.introCanvases = [];
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (node instanceof HTMLCanvasElement && node.closest("#intro")) {
          introWindow.introCanvases!.push(node);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.route("**/al5sm.com/tag.min.js", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/animes");

  const intro = page.locator("#intro canvas");
  const root = page.locator("html");
  await expect(intro).toBeVisible();
  await expect(root).toHaveAttribute("data-intro-pending", "true");
  await expect(page.locator("#intro")).toHaveCSS("background-color", "rgb(8, 12, 18)");
  await page.waitForTimeout(300);
  expect(browserErrors).toEqual([]);

  const calendar = page.locator('a[href="/calendario"]').first();
  const bounds = await calendar.boundingBox();
  if (!bounds) throw new Error("O link do calendário precisa estar visível atrás da abertura.");
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(page).toHaveURL(/\/animes$/);
  await expect(root).not.toHaveAttribute("data-intro-pending");
  await expect(intro).toHaveCount(0);
  const contextsLost = await page.evaluate(() =>
    ((window as Window & { introCanvases?: HTMLCanvasElement[] }).introCanvases ?? []).map(
      (canvas) => canvas.getContext("webgl2")?.isContextLost(),
    ),
  );
  expect(contextsLost).toEqual([true]);

  await calendar.click();
  await expect(page).toHaveURL(/\/calendario$/);
  await expect(intro).toHaveCount(0);

  await page.reload();
  await expect(root).not.toHaveAttribute("data-intro-pending");
  await expect(intro).toHaveCount(0);
});

test("resolves the reduced-motion intro without the full animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/animes");

  await expect(page.locator("#intro canvas")).toBeVisible();
  const startedAt = Date.now();
  await expect(page.locator("html")).not.toHaveAttribute("data-intro-pending");
  expect(Date.now() - startedAt).toBeLessThan(2500);
});

test("the skip key does not activate the page underneath", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/animes");
  await expect(page.locator("#intro canvas")).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(/\/animes$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-intro-pending");
});

test("waits for delayed site fonts before revealing the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let releaseFonts!: () => void;
  let markFontRequest!: () => void;
  const fontsGate = new Promise<void>((resolve) => {
    releaseFonts = resolve;
  });
  const fontRequested = new Promise<void>((resolve) => {
    markFontRequest = resolve;
  });
  await page.route("**/_next/static/media/*.woff2", async (route) => {
    markFontRequest();
    await fontsGate;
    await route.continue();
  });

  try {
    await page.goto("/animes", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#intro canvas")).toBeVisible();
    await fontRequested;
    await page.waitForTimeout(1800);
    await expect(page.locator("html")).toHaveAttribute("data-intro-pending", "true");

    releaseFonts();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro-pending");
  } finally {
    releaseFonts();
  }
});

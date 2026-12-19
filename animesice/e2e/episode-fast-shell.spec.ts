import { expect, test } from "./fixtures";
import { blockAds } from "./helpers";

test.beforeEach(async ({ page }) => blockAds(page));

for (const failure of ["error", "timeout"] as const) {
  test(`playback ${failure} refreshes a cached source once and shows a terminal error`, async ({ page }) => {
    await page.clock.install();
    await page.addInitScript(() => {
      sessionStorage.setItem("src:v2:retry-stream:1", JSON.stringify({
        source: { src: `${location.origin}/stale-video.mp4` },
        ts: Date.now(),
      }));
    });
    await page.route("**/*-video.mp4", () => {});
    const refreshes: string[] = [];
    await page.route(/\/api\/stream-source\?/, (route) => {
      refreshes.push(route.request().url());
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ src: new URL("/fresh-video.mp4", page.url()).href }),
      });
    });

    await page.goto("/animes/retry-stream/1", { waitUntil: "domcontentloaded" });
    await expect(page.locator("video")).toHaveAttribute("src", /stale-video\.mp4$/);
    if (failure === "error") {
      await page.locator("video").dispatchEvent("error");
    } else {
      await page.clock.fastForward(10_001);
    }
    await expect(page.locator("video")).toHaveAttribute("src", /fresh-video\.mp4$/);
    expect(refreshes).toHaveLength(1);
    expect(new URL(refreshes[0]).searchParams.get("refresh")).toBe("1");

    await page.locator("video").dispatchEvent("error");
    await expect(page.getByText("Falha ao carregar o vídeo.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
    expect(refreshes).toHaveLength(1);
  });
}

test("episode shell is visible while the stream source is still resolving", async ({ page }) => {
  const startedAt = Date.now();

  await page.goto("/animes/slow-stream/1", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Anime com stream lento" })).toBeVisible();
  await expect(
    page.locator("#body-content").getByTestId("episode-player-shell").first(),
  ).toBeVisible();
  expect(Date.now() - startedAt).toBeLessThan(6_000);
});

test("viewer can retry after stream resolution fails", async ({ page }) => {
  // Keep the loading shell observable even when the mocked failure is instantaneous.
  let releaseFailure!: () => void;
  const shellVisible = new Promise<void>((resolve) => { releaseFailure = resolve; });
  let attempts = 0;
  let refreshAttempts = 0;
  await page.context().addCookies([
    { name: "role", value: "USER", url: "http://localhost:3000" },
    { name: "access_token", value: "e2e-token", url: "http://localhost:3000" },
  ]);
  await page.route(/\/api\/stream-source\?/, (route) => {
    if (new URL(route.request().url()).searchParams.get("refresh") === "1") {
      refreshAttempts++;
    }
    return route.continue();
  });
  await page.route(/\/api\/stream\/source\/sse\?/, async (route) => {
    attempts += 1;
    await shellVisible;
    await route.fulfill({
      status: 200,
      headers: {
        "Access-Control-Allow-Origin": "http://localhost:3000",
        "Access-Control-Allow-Credentials": "true",
        "Cache-Control": "no-cache",
      },
      contentType: "text/event-stream",
      body: 'event: failed\ndata: {"error":"Stream temporariamente indisponível."}\n\n',
    });
  });

  await page.goto("/animes/retry-stream/1", { waitUntil: "domcontentloaded" });
  await expect(
    page.locator("#body-content").getByTestId("episode-player-shell").first(),
  ).toBeVisible();
  releaseFailure();
  await expect(page.getByTestId("episode-player-error")).toBeVisible();

  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect.poll(() => refreshAttempts).toBe(1);
  await expect(page.getByTestId("episode-player-error")).toHaveCount(0);
  expect(attempts).toBe(1);
});

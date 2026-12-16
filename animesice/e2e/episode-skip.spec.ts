import { expect, test } from "./fixtures";
import { blockAds } from "./helpers";

test("pula só o trecho marcado e preserva os pós-créditos", async ({ page }) => {
  await blockAds(page);
  const requests: URLSearchParams[] = [];
  await page.route("**/api/skip-times?*", (route) => {
    requests.push(new URL(route.request().url()).searchParams);
    return route.fulfill({
      json: [
        { type: "op", start: 0, end: 1.25 },
        { type: "ed", start: 2, end: 3 },
      ],
    });
  });
  await page.goto("/animes/skip-segments/1");
  const video = page.locator("video");
  const opening = page.getByRole("button", { name: "Pular abertura" });
  const ending = page.getByRole("button", { name: "Pular encerramento" });
  await expect(opening).toBeVisible();
  await expect(ending).toBeHidden();
  await opening.press("Enter");
  await expect(video).toHaveJSProperty("currentTime", 1.25);
  await expect(opening).toBeHidden();
  await expect(ending).toBeHidden();

  await video.evaluate((v: HTMLVideoElement) => { v.currentTime = 2; });
  await ending.click();
  await expect(video).toHaveJSProperty("currentTime", 3);
  await expect(ending).toBeHidden();
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("ended", false);
  await video.evaluate((v: HTMLVideoElement) => { v.currentTime = 0.5; });
  await expect(opening).toBeVisible();
  expect(requests.map((params) => Object.fromEntries(params))).toEqual([
    { malId: "20", episode: "1", duration: "4" },
  ]);
});

test("reproduz normalmente quando as marcações falham", async ({ page }) => {
  await blockAds(page);
  await page.route("**/api/skip-times?*", (route) => route.fulfill({ status: 502 }));
  const failed = page.waitForResponse("**/api/skip-times?*");
  await page.goto("/animes/skip-segments/1");
  await failed;
  const video = page.locator("video");
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: /Pular (abertura|encerramento)/ })).toHaveCount(0);
});

test("envia anilistId quando malId não está disponível e rejeita query inválida no endpoint", async ({
  page,
  request,
}) => {
  const badResponse = await request.get("/api/skip-times?malId=0&episode=1&duration=1440");
  expect(badResponse.status()).toBe(400);
  expect(badResponse.headers()["cache-control"]).toBe("no-store");
  expect(await badResponse.json()).toEqual([]);

  await blockAds(page);
  const requests: URLSearchParams[] = [];
  await page.route("**/api/skip-times?*", (route) => {
    requests.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: [] });
  });
  await page.goto("/animes/skip-segments-anilist/1");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests.map((params) => Object.fromEntries(params))).toEqual([
    { anilistId: "123", episode: "1", duration: "4" },
  ]);
});

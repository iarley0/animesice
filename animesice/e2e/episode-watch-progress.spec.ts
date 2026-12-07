import { expect, test } from "./fixtures";
import { blockAds, loginAs } from "./helpers";

test.beforeEach(async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("src:v2:retry-stream:1", JSON.stringify({
      source: { src: new URL("/icons/crystal_animation_h264.mp4", location.origin).href },
      ts: Date.now(),
    }));
  });
});

test("keeps playing after the first positive time update", async ({ page }) => {
  await page.goto("/animes/retry-stream/1");
  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(2);
  await video.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true;
    await el.play();
  });
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(1);
});

test("writes watch history with duration and completion through the native player", async ({ page }) => {
  const progress: Array<{ duration?: number; completed?: boolean }> = [];
  await page.route("**/watch-history/retry-stream/1", (route) => {
    progress.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchCredited: 0 } });
  });
  await page.goto("/animes/retry-stream/1");
  await expect(page.getByRole("textbox", { name: "Escrever comentário" })).toBeAttached();
  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(2);
  await video.evaluate((el: HTMLVideoElement) => {
    el.dispatchEvent(new Event("timeupdate"));
    el.dispatchEvent(new Event("ended"));
  });
  await expect.poll(() => progress).toContainEqual(
    expect.objectContaining({ duration: 3, completed: true }),
  );
  expect(progress).toHaveLength(1);
});

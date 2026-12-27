import { expect, test } from "./fixtures";
import { readFileSync } from "node:fs";

const mockBackendPort = process.env.MOCK_BACKEND_PORT || "3001";
const mockBackendUrl = `http://localhost:${mockBackendPort}`;

test("viewer switches servers, ignores stale results, and resumes playback time", async ({
  page,
  request,
}, testInfo) => {
  const animeSlug = `server-selection-${testInfo.project.name}`;
  const videoBytes = readFileSync("public/icons/crystal_animation_h264.mp4");
  await page.route(`${mockBackendUrl}/__e2e/video/**`, async (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Number(range[2]) : videoBytes.length - 1;
    const body = videoBytes.subarray(start, end + 1);
    await route.fulfill({
      status: range ? 206 : 200,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Content-Length": String(body.length),
        ...(range
          ? { "Content-Range": `bytes ${start}-${end}/${videoBytes.length}` }
          : {}),
      },
      body,
    });
  });

  const sourceRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/stream-source") sourceRequests.push(url.href);
  });

  try {
    await page.goto(`/animes/${animeSlug}/1`);
    const serverGroup = page.getByRole("group", {
      name: "Selecionar servidor",
    });
    const autoChip = serverGroup.getByRole("button", { name: "Automático" });
    const animesOnlineChip = serverGroup.getByRole("button", {
      name: "Animes Online",
    });
    const topAnimesChip = serverGroup.getByRole("button", {
      name: "Top Animes",
    });
    const video = page.locator("video");
    await expect(autoChip).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("combobox", { name: "Servidor" }),
    ).toHaveCount(0);
    await expect(video).toHaveAttribute(
      "src",
      `${mockBackendUrl}/__e2e/video/auto.mp4`,
    );
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.duration),
      )
      .toBeGreaterThan(2);
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.seekable.length),
      )
      .toBeGreaterThan(0);

    await video.evaluate((element: HTMLVideoElement) => {
      element.pause();
      element.currentTime = 2;
    });
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeCloseTo(2, 0);
    await video.evaluate((element: HTMLVideoElement) => {
      element.dispatchEvent(new Event("timeupdate", { bubbles: true }));
    });

    const staleSourceResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/api/stream-source" &&
        url.searchParams.get("sourceId") === "animesonline"
      );
    });
    await animesOnlineChip.click();
    await expect
      .poll(() =>
        sourceRequests.some((url) => url.includes("sourceId=animesonline")),
      )
      .toBe(true);
    await expect
      .poll(async () =>
        (
          await request.get(
            `${mockBackendUrl}/__e2e/pending-source?anime=${animeSlug}`,
          )
        ).json(),
      )
      .toMatchObject({ pending: true });

    await topAnimesChip.click();
    await expect(video).toHaveAttribute(
      "src",
      `${mockBackendUrl}/__e2e/video/topanimes.mp4`,
    );
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.duration),
      )
      .toBeGreaterThan(2);
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeCloseTo(2, 0);

    const release = await request.get(
      `${mockBackendUrl}/__e2e/release-source?anime=${animeSlug}`,
    );
    await expect(release.json()).resolves.toEqual({ released: true });
    await (await staleSourceResponse).finished();
    await expect(topAnimesChip).toHaveAttribute("aria-pressed", "true");
    await expect(video).toHaveAttribute(
      "src",
      `${mockBackendUrl}/__e2e/video/topanimes.mp4`,
    );

    await autoChip.click();
    await expect(video).toHaveAttribute(
      "src",
      `${mockBackendUrl}/__e2e/video/auto.mp4`,
    );
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.duration),
      )
      .toBeGreaterThan(2);
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeCloseTo(2, 0);
    expect(sourceRequests).toHaveLength(2);
  } finally {
    await request
      .get(`${mockBackendUrl}/__e2e/release-source?anime=${animeSlug}`)
      .catch(() => null);
  }
});

test("renders native select when more than 5 sources are available and supports episode issue reporting", async ({
  page,
}, testInfo) => {
  const animeSlug = `server-select-many-${testInfo.project.name}`;
  const manySources = [1, 2, 3, 4, 5, 6].map((i) => ({
    id: `srv-${i}`,
    label: `Servidor ${i}`,
  }));

  await page.route("**/api/stream-source**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        src: `${mockBackendUrl}/__e2e/video/auto.mp4`,
        availableSources: manySources,
        selectedSourceId: "srv-1",
      }),
    });
  });

  const postedReports: Array<{ targetType?: string; reason?: string }> = [];
  await page.route("**/report", async (route) => {
    const body = route.request().postDataJSON() as {
      targetType?: string;
      reason?: string;
    };
    postedReports.push(body);
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ id: "rep-1", ...body }),
    });
  });

  await page.goto(`/animes/${animeSlug}/1`);
  await expect(
    page.getByRole("combobox", { name: "Servidor" }),
  ).toBeVisible();
  await expect(page.getByTestId("source-chips")).toHaveCount(0);

  await page.getByRole("button", { name: "Reportar problema" }).click();
  await expect(
    page.getByRole("button", { name: "Vídeo não carrega" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Áudio/Legenda errada" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Episódio incorreto" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Vídeo não carrega" }).click();
  await expect(
    page.getByRole("button", { name: "Testar próxima fonte" }),
  ).toHaveCount(1);
});

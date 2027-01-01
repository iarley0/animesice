import { expect, test, type Page } from "@playwright/test";

const VAST_URL = "https://s.magsrv.com/v1/vast.php?idz=6157422";

function buildValidVastXml(mediaUrl: string, skipOffset = "00:00:01") {
  return `<?xml version="1.0" encoding="UTF-8"?>
<VAST version="3.0">
  <Ad id="e2e-ad-1">
    <InLine>
      <AdSystem>ExoClickMock</AdSystem>
      <AdTitle>E2E PreRoll</AdTitle>
      <Impression><![CDATA[https://s.magsrv.com/track/impression]]></Impression>
      <Creatives>
        <Creative id="c1">
          <Linear skipoffset="${skipOffset}">
            <Duration>00:00:10</Duration>
            <MediaFiles>
              <MediaFile delivery="progressive" type="video/mp4" width="640" height="360" bitrate="500">
                <![CDATA[${mediaUrl}]]>
              </MediaFile>
            </MediaFiles>
            <VideoClicks>
              <ClickThrough><![CDATA[https://example.com/sponsor]]></ClickThrough>
            </VideoClicks>
          </Linear>
        </Creative>
      </Creatives>
    </InLine>
  </Ad>
</VAST>`;
}

function defaultPublicSettings(overrides: Record<string, unknown> = {}) {
  return {
    siteName: "AnimesIce",
    siteDescription: "Catálogo de animes com streaming",
    registrationOpen: true,
    maintenanceMode: false,
    exoclickPrerollEnabled: true,
    exoclickPrerollMobileEnabled: true,
    exoclickPrerollVastUrl: VAST_URL,
    exoclickPrerollSkipAfterSec: 1,
    exoclickPrerollTimeoutMs: 2500,
    exoclickPrerollCooldownMin: 30,
    exoclickPopunderDesktopEnabled: true,
    monetagEnabled: false,
    ...overrides,
  };
}

async function setupExoClickStubs(
  page: Page,
  options: {
    settings?: Record<string, unknown>;
    vastHandler?: (url: string) => { status?: number; body: string; delayMs?: number };
    onVastRequest?: (url: string) => void;
    onStreamRequest?: (url: string, at: number) => void;
    streamResponse?: Record<string, unknown>;
    onExoDomainRequest?: (url: string) => void;
  } = {},
) {
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();

    if (url.includes("magsrv.com") || url.includes("pemsrv.com")) {
      options.onExoDomainRequest?.(url);

      if (url.includes("vast.php")) {
        options.onVastRequest?.(url);
        const result = options.vastHandler
          ? options.vastHandler(url)
          : { status: 200, body: '<VAST version="3.0"/>' };
        if (result.delayMs && result.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, result.delayMs));
        }
        return route.fulfill({
          status: result.status ?? 200,
          contentType: "application/xml",
          headers: {
            "Access-Control-Allow-Origin": "*",
          },
          body: result.body,
        });
      }

      if (url.includes("/track/")) {
        return route.fulfill({
          status: 204,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      }

      // Abort/stub popunder1000.js, venor.php and any other third-party ExoClick URLs
      if (url.includes("popunder1000.js")) {
        return route.fulfill({
          status: 200,
          contentType: "application/javascript",
          body: "/* mocked popunder1000.js */",
        });
      }
      if (url.includes("venor.php")) {
        return route.fulfill({
          status: 200,
          contentType: "text/plain",
          headers: { "Access-Control-Allow-Origin": "*" },
          body: "0",
        });
      }
      return route.abort();
    }

    if (url.includes("/settings/public")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "Access-Control-Allow-Origin": new URL(page.url() || "http://localhost:3000").origin,
          "Access-Control-Allow-Credentials": "true",
        },
        body: JSON.stringify(defaultPublicSettings(options.settings)),
      });
    }

    if (
      (url.includes("/stream/source") && !url.includes("/sse")) ||
      url.includes("/api/stream-source")
    ) {
      options.onStreamRequest?.(url, Date.now());
      if (options.streamResponse) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "Access-Control-Allow-Origin": new URL(page.url() || "http://localhost:3000").origin,
            "Access-Control-Allow-Credentials": "true",
          },
          body: JSON.stringify(options.streamResponse),
        });
      }
    }

    return route.continue();
  });
}

test.describe("ExoClick monetization (VAST pre-roll & desktop popunder)", () => {
  test("plays valid VAST pre-roll, preloads episode stream in parallel, and releases player on skip", async ({
    page,
    baseURL,
  }) => {
    const appOrigin = baseURL || "http://localhost:3000";
    const localMp4 = `${appOrigin}/icons/crystal_animation_h264.mp4`;
    const streamRequestTimes: number[] = [];
    let vastRequested = false;

    await setupExoClickStubs(page, {
      settings: {
        exoclickPrerollSkipAfterSec: 3,
        exoclickPopunderDesktopEnabled: false,
      },
      vastHandler: () => ({
        status: 200,
        body: buildValidVastXml(localMp4, "00:00:03"),
      }),
      onVastRequest: () => {
        vastRequested = true;
      },
      onStreamRequest: (_url, at) => {
        streamRequestTimes.push(at);
      },
      streamResponse: {
        animeSlug: "retry-stream",
        episodeNumber: 1,
        src: localMp4,
        rawVideoUrl: null,
        embedUrl: null,
        reextracted: false,
        thumbnailUrl: null,
      },
    });

    await page.goto("/animes/retry-stream/1", { waitUntil: "domcontentloaded" });

    const gate = page.getByTestId("preroll-gate");
    await expect(gate).toBeVisible();
    await expect.poll(() => vastRequested).toBe(true);

    // Stream source request must start in parallel BEFORE the user skips the pre-roll
    await expect.poll(() => streamRequestTimes.length).toBeGreaterThan(0);
    const streamStartedBeforeSkip = streamRequestTimes[0]!;

    const skipButton = gate.getByRole("button", { name: /Pular anúncio/i });
    await expect(skipButton).toBeVisible();
    await expect(skipButton).toBeDisabled();
    await expect(skipButton).toHaveText(/Pular em \d+s/);
    // Wait until the countdown completes and the skip button becomes enabled
    await expect(skipButton).toBeEnabled({ timeout: 6000 });
    await expect(skipButton).toHaveText("Pular anúncio");

    const skippedAt = Date.now();
    expect(streamStartedBeforeSkip).toBeLessThanOrEqual(skippedAt);

    await skipButton.click();
    await expect(gate).toBeHidden();

    // Episode player video should now be rendered without the preroll overlay
    const episodeVideo = page.locator("video").first();
    await expect(episodeVideo).toBeVisible();
    await expect(episodeVideo).toHaveAttribute("controls", "");
  });

  test("fail-open when VAST returns empty XML", async ({ page }) => {
    let vastRequested = false;
    await setupExoClickStubs(page, {
      vastHandler: () => ({ status: 200, body: '<VAST version="3.0"/>' }),
      onVastRequest: () => {
        vastRequested = true;
      },
    });

    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await expect.poll(() => vastRequested).toBe(true);
    await expect(page.getByTestId("preroll-gate")).toBeHidden({ timeout: 5000 });
    await expect(page.locator("video").first()).toBeVisible();
  });

  test("fail-open when VAST times out (> 2.5s)", async ({ page }) => {
    let vastRequested = false;
    await setupExoClickStubs(page, {
      settings: { exoclickPrerollTimeoutMs: 2500 },
      vastHandler: () => ({
        status: 200,
        delayMs: 3200,
        body: '<VAST version="3.0"/>',
      }),
      onVastRequest: () => {
        vastRequested = true;
      },
    });

    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await expect.poll(() => vastRequested).toBe(true);
    await expect(page.getByTestId("preroll-gate")).toBeHidden({ timeout: 6000 });
    await expect(page.locator("video").first()).toBeVisible();
  });

  test("respects 30-minute frequency capping after successful impression", async ({
    page,
    baseURL,
  }) => {
    const appOrigin = baseURL || "http://localhost:3000";
    const localMp4 = `${appOrigin}/icons/crystal_animation_h264.mp4`;
    let vastCount = 0;

    await setupExoClickStubs(page, {
      settings: { exoclickPrerollSkipAfterSec: 1, exoclickPrerollCooldownMin: 30 },
      vastHandler: () => ({
        status: 200,
        body: buildValidVastXml(localMp4, "00:00:01"),
      }),
      onVastRequest: () => {
        vastCount += 1;
      },
    });

    // Episode 1: impression happens and stores animesice_preroll_last_at
    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    const gate = page.getByTestId("preroll-gate");
    await expect(gate).toBeVisible();
    await expect.poll(() => vastCount).toBe(1);
    await expect
      .poll(async () =>
        page.evaluate(() => window.localStorage.getItem("animesice_preroll_last_at")),
      )
      .not.toBeNull();

    // Navigate to episode 2 within cooldown window -> NO second VAST request
    await page.goto("/animes/skip-segments/2", { waitUntil: "domcontentloaded" });
    await expect(page.locator("video").first()).toBeVisible();
    await page.waitForTimeout(800);
    expect(vastCount).toBe(1);
  });

  test("desktop injects popunder (6064024) and both Delegate-CH meta tags once", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Desktop-only isolation check",
    );

    await setupExoClickStubs(page, {
      vastHandler: () => ({ status: 200, body: '<VAST version="3.0"/>' }),
    });

    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await expect
      .poll(() => page.locator('script[data-exoclick-popunder="6064024"]').count())
      .toBe(1);

    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="magsrv"]')).toHaveCount(1);
    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="pemsrv"]')).toHaveCount(1);
  });

  test("mobile never injects popunder or pemsrv CH, but keeps magsrv CH and runs VAST", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Mobile-only isolation check",
    );

    let vastRequested = false;
    await setupExoClickStubs(page, {
      vastHandler: () => ({ status: 200, body: '<VAST version="3.0"/>' }),
      onVastRequest: () => {
        vastRequested = true;
      },
    });

    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await expect.poll(() => vastRequested).toBe(true);

    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="magsrv"]')).toHaveCount(1);
    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="pemsrv"]')).toHaveCount(0);
    await expect(page.locator('script[data-exoclick-popunder="6064024"]')).toHaveCount(0);
  });

  test("PWA standalone never injects popunder or pemsrv CH, but keeps magsrv CH and runs VAST", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const originalMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return originalMatchMedia(query);
      };
    });

    let vastRequested = false;
    await setupExoClickStubs(page, {
      vastHandler: () => ({ status: 200, body: '<VAST version="3.0"/>' }),
      onVastRequest: () => {
        vastRequested = true;
      },
    });

    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await expect.poll(() => vastRequested).toBe(true);

    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="magsrv"]')).toHaveCount(1);
    await expect(page.locator('meta[http-equiv="Delegate-CH"][data-exoclick-ch="pemsrv"]')).toHaveCount(0);
    await expect(page.locator('script[data-exoclick-popunder="6064024"]')).toHaveCount(0);
  });

  test("global exclusions block magsrv/pemsrv scripts, meta tags, and requests", async ({
    page,
    context,
    baseURL,
  }) => {
    const appOrigin = baseURL || "http://localhost:3000";
    const exoRequests: string[] = [];

    await setupExoClickStubs(page, {
      onExoDomainRequest: (url) => exoRequests.push(url),
    });

    const assertNoExoClick = async () => {
      await page.waitForTimeout(400);
      await expect(page.locator('script[data-exoclick-popunder="6064024"]')).toHaveCount(0);
      await expect(page.locator('meta[data-exoclick-ch="magsrv"]')).toHaveCount(0);
      await expect(page.locator('meta[data-exoclick-ch="pemsrv"]')).toHaveCount(0);
    };

    // Suppressed routes without ad-free cookie
    for (const routePath of ["/entrar", "/room/e2e-room", "/sala/e2e-sala", "/admin"]) {
      await page.goto(routePath, { waitUntil: "domcontentloaded" });
      await assertNoExoClick();
    }

    // Episode route WITH animesice_adfree=1 cookie
    await context.addCookies([
      { name: "animesice_adfree", value: "1", url: appOrigin },
    ]);
    await page.goto("/animes/skip-segments/1", { waitUntil: "domcontentloaded" });
    await assertNoExoClick();

    expect(exoRequests).toEqual([]);
  });

  test("Monetag script (12367722) is governed by monetagEnabled and respects ad-free", async ({
    page,
    context,
    baseURL,
  }) => {
    const appOrigin = baseURL || "http://localhost:3000";
    let monetagEnabled = false;
    await page.route("**/al5sm.com/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "/* mocked monetag */",
      });
    });
    await setupExoClickStubs(page, {
      settings: {
        exoclickPrerollEnabled: false,
        exoclickPopunderDesktopEnabled: false,
        monetagEnabled: false,
      },
    });
    await page.route("**/api/settings/public", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          siteName: "AnimesIce",
          siteDescription: "Animes",
          registrationOpen: true,
          maintenanceMode: false,
          exoclickPrerollEnabled: false,
          exoclickPrerollMobileEnabled: false,
          exoclickPrerollVastUrl: "https://s.magsrv.com/v1/vast.php?idz=6157422",
          exoclickPrerollSkipAfterSec: 5,
          exoclickPrerollTimeoutMs: 2500,
          exoclickPrerollCooldownMin: 30,
          exoclickPopunderDesktopEnabled: false,
          monetagEnabled,
        }),
      });
    });

    await page.goto("/inicio", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    await expect(page.locator('script[src="https://al5sm.com/tag.min.js"]')).toHaveCount(0);

    monetagEnabled = true;
    await page.goto("/inicio", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('script[src="https://al5sm.com/tag.min.js"][data-zone="12367722"]'),
    ).toHaveCount(1);

    await context.addCookies([
      { name: "animesice_adfree", value: "1", url: appOrigin },
    ]);
    await page.goto("/inicio", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    await expect(page.locator('script[src="https://al5sm.com/tag.min.js"]')).toHaveCount(0);
  });
});

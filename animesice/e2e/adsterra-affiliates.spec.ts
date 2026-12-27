import { expect, test, type Page } from "@playwright/test";

const POPUNDER_URL =
  "https://abscloud.org/1/be7d470938b101d1882ffe14163cc7d1";
const SOCIAL_BAR_URL =
  "https://bauval.org/14/acf7e0b33080a548899107da5a4f9776";

const MOCK_AFFILIATE = {
  id: "aff-e2e-1",
  animeId: null,
  provider: "AMAZON",
  placement: "CATALOG",
  title: "Mangá Frieren Vol. 1",
  subtitle: "Edição física em português",
  badge: "Ver na Amazon",
  imageUrl: "https://m.media-amazon.com/images/I/test-cover.jpg",
  affiliateUrl: "https://www.amazon.com.br/dp/B0EXAMPLE",
};

async function blockThirdPartyAds(page: Page) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (
      url.includes("abscloud.org") ||
      url.includes("bauval.org") ||
      url.includes("al5sm.com") ||
      url.includes("googlesyndication.com")
    ) {
      return route.abort();
    }
    return route.continue();
  });
}

test.describe("Adsterra gating and Monetag removal", () => {
  test("desktop web injects Social Bar and Popunder once without Monetag", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Desktop-only assertion");
    await blockThirdPartyAds(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/inicio");

    const socialBar = page.locator('script[data-adsterra="social-bar"]');
    const popunder = page.locator('script[data-adsterra="popunder"]');

    await expect(socialBar).toHaveCount(1);
    await expect(socialBar).toHaveAttribute("src", SOCIAL_BAR_URL);
    await expect(socialBar).toHaveAttribute("data-cfasync", "false");

    await expect(popunder).toHaveCount(1);
    await expect(popunder).toHaveAttribute("src", POPUNDER_URL);
    await expect(popunder).toHaveAttribute("data-cfasync", "false");

    await expect(page.locator('script[src*="al5sm.com"]')).toHaveCount(0);
    await expect(page.locator("#monetag-loader")).toHaveCount(0);
  });

  test("mobile viewport injects Social Bar only (no Popunder)", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "Mobile-only assertion");
    await blockThirdPartyAds(page);
    await page.goto("/inicio");

    await expect(page.locator('script[data-adsterra="social-bar"]')).toHaveCount(1);
    await expect(page.locator('script[data-adsterra="popunder"]')).toHaveCount(0);
    await expect(page.locator('script[src*="al5sm.com"]')).toHaveCount(0);
  });

  test("standalone/PWA mode suppresses Popunder", async ({ page, isMobile }) => {
    test.skip(isMobile, "Emulate standalone on desktop project");
    await blockThirdPartyAds(page);
    await page.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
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
        return origMatchMedia(query);
      };
    });
    await page.goto("/inicio");

    await expect(page.locator('script[data-adsterra="social-bar"]')).toHaveCount(1);
    await expect(page.locator('script[data-adsterra="popunder"]')).toHaveCount(0);
  });

  test("adfree cookie suppresses all Adsterra scripts", async ({
    page,
    context,
    baseURL,
  }) => {
    await blockThirdPartyAds(page);
    const url = baseURL || "http://localhost:3000";
    await context.addCookies([
      { name: "animesice_adfree", value: "1", url },
    ]);
    await page.goto("/inicio");

    await expect(page.locator("script[data-adsterra]")).toHaveCount(0);
  });

  test("auth and admin routes suppress Adsterra scripts", async ({ page }) => {
    await blockThirdPartyAds(page);
    await page.goto("/entrar");
    await expect(page.locator("script[data-adsterra]")).toHaveCount(0);

    await page.goto("/admin");
    await expect(page.locator("script[data-adsterra]")).toHaveCount(0);
  });

  test("affiliate API returns mocked card responsively without overflow when not adfree", async ({
    page,
  }) => {
    await blockThirdPartyAds(page);
    await page.route("**/api/affiliates**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([MOCK_AFFILIATE]),
      }),
    );
    await page.route("**/m.media-amazon.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#1a2433"/></svg>',
      }),
    );

    await page.goto("/animes/frieren");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});

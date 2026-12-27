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

const MOCK_ADMIN_OFFER = {
  ...MOCK_AFFILIATE,
  priority: 10,
  active: true,
  clicks: 4,
  createdAt: "2026-12-27T12:00:00.000Z",
  updatedAt: "2026-12-27T12:00:00.000Z",
  anime: null,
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
});

test.describe("AffiliateCard and Admin Afiliados", () => {
  test("renders AffiliateCard from matched API mock without horizontal overflow", async ({
    page,
  }) => {
    await blockThirdPartyAds(page);
    let affiliateMockMatched = false;

    await page.route("**/api/affiliates**", (route) => {
      affiliateMockMatched = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([MOCK_AFFILIATE]),
      });
    });
    await page.route("**/m.media-amazon.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#1a2433"/></svg>',
      }),
    );

    await page.goto("/animes/lista-e2e");

    const card = page.locator("aside", {
      hasText: MOCK_AFFILIATE.title,
    });
    await expect(card).toBeVisible();
    expect(affiliateMockMatched).toBe(true);
    await expect(card).toContainText("Link de afiliado");
    await expect(card.locator('a[rel="sponsored noopener noreferrer"]')).toHaveText(
      /Ver na Amazon/,
    );

    // Verify catalog position: card appears after the synopsis section in DOM & vertical layout.
    const isAfterSynopsis = await page.evaluate((title) => {
      const headings = Array.from(document.querySelectorAll("h2"));
      const synopsisHeading = headings.find((h) =>
        /sinopse/i.test(h.textContent ?? ""),
      );
      const aside = Array.from(document.querySelectorAll("aside")).find((el) =>
        (el.textContent ?? "").includes(title),
      );
      if (!synopsisHeading || !aside) return false;
      const relation = synopsisHeading.compareDocumentPosition(aside);
      return Boolean(relation & Node.DOCUMENT_POSITION_FOLLOWING);
    }, MOCK_AFFILIATE.title);
    expect(isAfterSynopsis).toBe(true);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  });

  test("admin Afiliados create, preview, and active toggle flow", async ({
    page,
    context,
    baseURL,
  }) => {
    await blockThirdPartyAds(page);
    const url = baseURL || "http://localhost:3099";
    await context.addCookies([{ name: "role", value: "ADMIN", url }]);
    let postBody: Record<string, unknown> | null = null;
    let patchBody: Record<string, unknown> | null = null;
    let clickTrackRequests = 0;

    await page.route("**/api/affiliates/*/click", (route) => {
      clickTrackRequests += 1;
      return route.fulfill({ status: 204 });
    });

    await page.route("**/api/user/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "admin-1",
          email: "admin@animesice.app",
          name: "Admin",
          userName: "admin",
          role: "ADMIN",
        }),
      }),
    );

    await page.route("**/api/admin/affiliates**", (route) => {
      const method = route.request().method();
      const url = route.request().url();
      if (url.includes("/stats")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            total: 1,
            active: 1,
            inactive: 0,
            totalClicks: 4,
            byProvider: [{ provider: "AMAZON", count: 1, clicks: 4 }],
          }),
        });
      }

      if (method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [MOCK_ADMIN_OFFER],
            meta: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
          }),
        });
      }
      if (method === "POST") {
        postBody = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ ...MOCK_ADMIN_OFFER, id: "aff-new-2", ...postBody }),
        });
      }
      if (method === "PATCH") {
        patchBody = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ...MOCK_ADMIN_OFFER, ...patchBody }),
        });
      }
      return route.continue();
    });

    await page.goto("/admin/afiliados");
    await expect(page.getByRole("heading", { name: "Afiliados" })).toBeVisible();
    await expect(page.getByText(MOCK_ADMIN_OFFER.title)).toBeVisible();

    // Exercise active toggle switch
    const toggle = page.getByRole("switch", {
      name: `Desativar ${MOCK_ADMIN_OFFER.title}`,
    });
    await toggle.click();
    await expect.poll(() => patchBody).toEqual({ active: false });

    // Exercise create form & live preview
    await page.getByRole("button", { name: "Nova oferta" }).click();
    await page.getByLabel("Título", { exact: true }).fill("Box Naruto Vol. 1");
    await page
      .getByLabel("URL de afiliado (HTTPS)")
      .fill("https://www.amazon.com.br/dp/B0NARUTO");
    await page
      .getByLabel("URL da imagem (HTTPS, obrigatória)")
      .fill("https://m.media-amazon.com/images/I/naruto.jpg");

    const preview = page.locator("aside", { hasText: "Box Naruto Vol. 1" });
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("Link de afiliado");
    const previewBtn = preview.getByRole("button", { name: /Ver na Amazon/i });
    await expect(previewBtn).toBeDisabled();
    expect(clickTrackRequests).toBe(0);

    await page.getByRole("button", { name: "Criar oferta" }).click();
    await expect.poll(() => postBody?.title).toBe("Box Naruto Vol. 1");
    await expect.poll(() => postBody?.affiliateUrl).toBe(
      "https://www.amazon.com.br/dp/B0NARUTO",
    );
    expect(clickTrackRequests).toBe(0);
  });
});

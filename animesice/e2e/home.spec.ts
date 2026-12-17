import { test, expect } from "./fixtures";
import { blockAds } from "./helpers";

test.describe("Homepage & Shelf Navigation", () => {
  test.beforeEach(async ({ page }) => {
    await blockAds(page);
    // The local visual editor captures clicks and keys while its picker is open.
    await page.route("http://localhost:8400/**", (route) => route.abort());
  });

  test("restores an httpOnly session after navigation and reload", async ({
    page,
  }) => {
    let meRequests = 0;
    let refreshRequests = 0;

    await page.context().addCookies([
      {
        name: "role",
        value: "USER",
        url: "http://localhost:3000",
      },
      {
        name: "refresh_token",
        value: "valid-refresh-token",
        url: "http://localhost:3001",
        httpOnly: true,
      },
    ]);
    await page.route("**/user/me", async (route) => {
      meRequests += 1;
      await route.fulfill({
        status: meRequests === 1 ? 401 : 200,
        contentType: "application/json",
        body: JSON.stringify(
          meRequests === 1
            ? { message: "Unauthorized" }
            : {
                id: "viewer-1",
                email: "viewer@test.dev",
                name: "Viewer",
                userName: "viewer",
                avatar: null,
                bio: null,
                myAnimeList: null,
                role: "USER",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
        ),
      });
    });
    await page.route("**/auth/refresh", async (route) => {
      refreshRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    });

    await page.goto("/");
    await page.getByRole("link", { name: "Explorar catálogo", exact: true }).click();
    const profileLink = page
      .locator('a[href="/configuracoes"]')
      .filter({ hasText: "Viewer" })
      .first();
    await expect(profileLink).toHaveCount(1);

    await page
      .getByRole("link", { name: "Lançamentos", exact: true })
      .last()
      .click();
    await page.reload();

    await expect(profileLink).toHaveCount(1);
    expect(refreshRequests).toBe(1);
    expect(meRequests).toBeGreaterThanOrEqual(3);
  });

  test("preserves the discovery homepage at /inicio", async ({ page }) => {
    await page.goto("/inicio");

    // Verify accessible h1 tag exists
    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toBeVisible();
    await expect(h1).toContainText("Sua próxima história");
    const discovery = page.getByRole("navigation", { name: "Descobrir animes" });
    await expect(discovery.getByRole("link", { name: "Dublados", exact: true })).toHaveAttribute("href", "/buscar?audio=DUBLADO");
    await expect(discovery.getByRole("link", { name: "Novos episódios" })).toHaveAttribute("href", "/lancamentos");
    const sections = await page.locator("main h2").allTextContents();
    const latestIndex = sections.findIndex((text) => text.startsWith("Últimos episódios"));
    expect(latestIndex).toBeGreaterThanOrEqual(0);
    expect(latestIndex).toBeLessThan(sections.indexOf("Melhores avaliados"));

    // Check main content presence
    await expect(page.locator("body")).toBeVisible();
  });

  test("app Início tab returns to /inicio and stays active", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/calendario");

    const homeTab = page.getByRole("navigation", { name: "Navegação inferior" }).getByRole("link", { name: "INÍCIO" });
    await homeTab.click();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(homeTab).toHaveAttribute("aria-current", "page");
  });

  test("carousel selection is accessible and respects reduced motion", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/inicio");
    const second = page.getByRole("button", { name: "Destaque 2:", exact: false });
    await second.focus();
    await page.keyboard.press("Enter");
    await expect(second).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#hero-title")).toHaveText("Uma história para descobrir");
    await expect(page.getByRole("button", { name: "Pausar destaques" })).toHaveCount(0);
    for (const width of [320, 480, 768]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const slide = await page.locator('[aria-roledescription="slide"]').boundingBox();
      const action = await page.getByRole("link", { name: "Ver anime", exact: true }).boundingBox();
      expect(slide!.x + slide!.width).toBeLessThanOrEqual(width);
      expect(action!.x + action!.width).toBeLessThanOrEqual(width);
    }
  });

  test("pausing the carousel survives pointer leave and focus changes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/inicio");
    await page.getByRole("button", { name: "Pausar destaques" }).click();
    await page.getByRole("link", { name: "Explorar catálogo" }).focus();
    await page.mouse.move(0, 0);
    await page.clock.install();
    await page.clock.fastForward(8000);
    await expect(page.getByRole("button", { name: "Destaque 1:", exact: false })).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Reproduzir destaques automaticamente" }).click();
    await page.getByRole("link", { name: "Explorar catálogo" }).focus();
    await page.mouse.move(0, 0);
    await page.clock.fastForward(8000);
    await expect(page.getByRole("button", { name: "Destaque 2:", exact: false })).toHaveAttribute("aria-current", "true");
  });

  test("loads the Monetag tag for visitors without the ad-free cookie", async ({
    page,
  }) => {
    const monetagRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("al5sm.com")) {
        monetagRequests.push(request.url());
      }
    });
    await page.goto("/");

    const monetagScript = page.locator("script#monetag-loader");
    await expect(monetagScript).toHaveCount(1);
    // O blockAds do beforeEach aborta al5sm.com — basta a request ter iniciado.
    await expect
      .poll(() => monetagRequests.length)
      .toBeGreaterThan(0);
    await expect(monetagScript).toHaveAttribute("data-zone", "12367722");
    await expect(monetagScript).toHaveAttribute(
      "src",
      "https://al5sm.com/tag.min.js",
    );
  });

  test("does not load Monetag for ad-free users (animesice_adfree=1)", async ({
    page,
  }) => {
    const monetagRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("al5sm.com")) {
        monetagRequests.push(request.url());
      }
    });
    await page.context().addCookies([
      {
        name: "animesice_adfree",
        value: "1",
        url: "http://localhost:3000",
      },
    ]);

    await page.goto("/");

    await expect(page.locator("script#monetag-loader")).toHaveCount(0);
    expect(monetagRequests).toHaveLength(0);
  });

  test("renders the AdSense slot and injects the loader on demand", async ({
    page,
  }) => {
    await page.goto("/inicio");

    // PUBLIC_ADSENSE_SLOT=0000000001 no build do e2e (e2e/start-test-server.sh).
    const slot = page.locator("ins.adsbygoogle[data-ad-slot='0000000001']");
    await expect(slot).toHaveCount(1);

    // O loader só entra quando o slot se aproxima da viewport.
    await slot.scrollIntoViewIfNeeded();
    await expect(page.locator("script[data-adsense-loader]")).toHaveCount(1);
  });

  test("header is sticky and retracts on scroll down and reappears on scroll up", async ({ page }) => {
    await page.goto("/inicio");

    const header = page.locator("header");
    await expect(header).toBeVisible();
    await expect(header).toHaveClass(/sticky/);
    await expect(header).toHaveClass(/translate-y-0/);

    // Scroll down past threshold
    await page.evaluate(() => {
      window.scrollTo(0, 400);
      window.dispatchEvent(new Event("scroll"));
    });
    await expect(header).toHaveClass(/-translate-y-full/);

    // Scroll up
    await page.evaluate(() => {
      window.scrollTo(0, 250);
      window.dispatchEvent(new Event("scroll"));
    });
    await expect(header).toHaveClass(/translate-y-0/);

    // Near top of page always visible
    await page.evaluate(() => {
      window.scrollTo(0, 20);
      window.dispatchEvent(new Event("scroll"));
    });
    await expect(header).toHaveClass(/translate-y-0/);
  });

  test("institutional landing links directly to the existing anime catalog", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: /O que assistir hoje/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Explorar animes/ }).first()).toHaveAttribute("href", "/animes");
    await expect(page.locator(".landing-hero").getByRole("link", { name: "Calendário" })).toHaveAttribute("href", "/calendario");
    await expect(page.getByRole("link", { name: "Entrar no gacha" })).toHaveAttribute("href", "/gacha");
    await expect(page.getByRole("heading", { name: "Qual vai ser o próximo?" })).toBeVisible();
    await expect(page.locator(".landing-finale .landing-button")).toHaveAttribute("href", "/animes");
    await expect(page.locator(".landing-finale .landing-text-link")).toHaveAttribute("href", "/calendario");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro-pending");
    await expect(page.locator(".landing-hero canvas")).toHaveCount(0);
    await expect(page.locator('.landing-showcase img[fetchpriority="high"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Descubra, assista e colecione/);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  });

  test("landing pairs the first cover with its actual calendar day", async ({ page }) => {
    await page.goto("/");
    const preview = page.getByRole("region", { name: "Na programação" });
    const first = preview.getByRole("listitem").first();
    await expect(first.locator("img")).toHaveCSS("animation-name", "none");
    const day = await first.locator("strong").innerText();
    const title = await first.locator("span").innerText();
    await preview.getByRole("link").click();
    const group = page.locator("section").filter({ has: page.getByRole("heading", { name: day }) });
    await expect(group.getByText(title, { exact: true })).toBeVisible();
  });

  test("one cover travels to its day and back with scroll", async ({ page, isMobile }) => {
    test.skip(isMobile, "Mobile shows the static schedule");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const season = page.locator(".landing-season");
    const cover = season.locator("li img").first();
    await expect(cover).toHaveCSS("animation-name", "landing-schedule");
    const src = await cover.getAttribute("src");
    const sources = await season.locator("img").evaluateAll(images => images.map(image => image.getAttribute("src")));
    expect(sources.filter(source => source === src)).toHaveLength(1);
    const moveTo = (top: number) => season.evaluate((el, y) => {
      window.scrollBy({ top: el.getBoundingClientRect().top - y, behavior: "instant" });
    }, top);
    await moveTo(540);
    await expect.poll(async () => (await cover.boundingBox())?.width).toBeGreaterThan(180);
    await moveTo(70);
    await expect.poll(() => cover.evaluate(img => {
      const row = img.closest("li")!.getBoundingClientRect();
      return Math.abs(img.getBoundingClientRect().left - row.left);
    })).toBeLessThan(1);
    await moveTo(540);
    await expect.poll(async () => (await cover.boundingBox())?.width).toBeGreaterThan(180);
    await expect(cover).toHaveAttribute("src", src!);
  });

  test("keeps the existing paginated catalog at /animes", async ({ page }) => {
    await page.goto("/animes");
    await expect(page.getByRole("heading", { level: 1, name: "Animes" })).toBeVisible();
  });

  test("previews card finishes with the keyboard", async ({ page }) => {
    await page.goto("/#colecionaveis");
    const finishes = page.getByRole("group", { name: "Experimente um acabamento" });
    const card = page.locator(".landing-specimen");
    await card.hover();
    await expect(card.locator(".landing-reflection")).toHaveCount(0);
    await finishes.getByRole("radio", { name: "Holo" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(finishes.getByRole("radio", { name: "Gold" })).toBeChecked();
    await expect(card).toHaveAttribute("data-foil", "GOLD");
    await expect(card.locator(".gold-foil-overlay")).toBeVisible();
    await expect(card.locator(".landing-finish-sweep")).toHaveCSS("animation-name", "none");
    await expect(card.locator("canvas")).toHaveCount(0);
  });

  test("animates the foil only after a finish is selected", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/#colecionaveis");
    const sweep = page.locator(".landing-finish-sweep");
    await expect(sweep).toHaveCount(0);
    await page.getByRole("radio", { name: "Gold" }).check();
    await expect(sweep).toHaveCSS("animation-name", "landing-finish-sweep");
    await page.getByRole("radio", { name: "Ink" }).check();
    await expect(page.locator(".landing-specimen")).toHaveAttribute("data-foil", "INK");
    await expect(sweep).toHaveCSS("animation-name", "landing-finish-sweep");
  });

  test("landing remains usable at mobile widths with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto("/");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.getByRole("heading", { level: 1, name: /O que assistir hoje/ })).toBeVisible();
      const cta = await page.locator(".landing-header__cta").boundingBox();
      expect(cta?.height).toBeGreaterThanOrEqual(44);
      const index = page.locator(".landing-index a").last();
      const indexBounds = await index.boundingBox();
      expect(indexBounds!.x + indexBounds!.width).toBeLessThanOrEqual(width);
      await expect(page.locator(".landing-station")).toHaveCSS("animation-name", "none");
      await expect(page.locator(".landing-title-line").first()).toHaveCSS("animation-name", "none");
    }
  });

  test("landing keeps both actions available during the station entrance", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const hero = page.locator(".landing-hero");
    await expect(hero.locator(".landing-station")).toHaveCSS("animation-name", "landing-arrival");
    await expect(hero.getByRole("heading")).toBeInViewport();
    await expect(hero.getByRole("link", { name: "Explorar animes" })).toBeInViewport();
    await expect(hero.getByRole("link", { name: "Calendário" })).toBeInViewport();
    await expect(hero.getByRole("button")).toHaveCount(0);
  });

  test("desktop collection follows scroll without hiding the controls", async ({ page, isMobile }) => {
    test.skip(isMobile, "Scroll depth is reserved for desktop");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const deck = page.locator(".landing-deck-stack");
    await expect(deck).toHaveCSS("animation-name", "landing-present");

    const stage = page.locator(".landing-preview__stage");
    await stage.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      window.scrollTo(0, scrollY + rect.top - innerHeight + rect.height * 0.1);
    });
    await expect.poll(() => deck.evaluate((element) => element.getAnimations()[0]?.currentTime?.toString())).toMatch(/%/);
    const initial = await deck.evaluate((element) => getComputedStyle(element).transform);
    await stage.scrollIntoViewIfNeeded();
    await expect.poll(() => deck.evaluate((element) => getComputedStyle(element).transform)).not.toBe(initial);
    await expect(page.getByRole("group", { name: "Experimente um acabamento" })).toBeVisible();
  });
});

test.describe("landing without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("shows discovery and schedule without hydration", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-route-loading]")).toBeHidden();
    await expect(page.locator(".landing-hero .landing-button")).toBeVisible();
    await expect(page.locator(".landing-showcase")).toBeVisible();
    await expect(page.locator(".landing-season")).toBeVisible();
  });
});

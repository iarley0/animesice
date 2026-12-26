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
    await page.getByRole("link", { name: "Catálogo" }).first().click();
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

  test("Monetag respects cooldown across reloads and stays active in standalone mode", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return origMatchMedia(query);
      };
    });

    await page.goto("/");
    const monetagScript = page.locator("script#monetag-loader");
    await expect(monetagScript).toHaveCount(1);
    await expect(monetagScript).toHaveAttribute("data-zone", "12367722");
    await expect(monetagScript).toHaveAttribute("src", "https://al5sm.com/tag.min.js");
    const recorded = await page.evaluate(() =>
      Number(localStorage.getItem("animesice:monetag-last-injected")),
    );
    expect(recorded).toBeGreaterThan(0);

    await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(2000);
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(() => resolve(true), { timeout: 2600 });
          } else {
            window.setTimeout(() => resolve(true), 1300);
          }
        }),
    );
    await expect(page.locator("script#monetag-loader")).toHaveCount(0);

    await page.evaluate(() => {
      localStorage.setItem(
        "animesice:monetag-last-injected",
        String(Date.now() - 125_000),
      );
    });
    await page.reload({ waitUntil: "load" });
    await expect(page.locator("script#monetag-loader")).toHaveCount(1);
    await expect(page.locator("script#monetag-loader")).toHaveAttribute("data-zone", "12367722");
  });

  test("bfcache pageshow (persisted: true) preserves the current route without reloading", async ({
    page,
  }) => {
    await page.goto("/calendario");
    await page.evaluate(() => {
      (window as Window & { __bfcacheSentinel?: number }).__bfcacheSentinel = 1;
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    });
    expect(await page.evaluate(() => document.documentElement.hidden)).toBe(false);

    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(await page.evaluate(() => document.documentElement.hidden)).toBe(false);
    expect(new URL(page.url()).pathname).toBe("/calendario");
    expect(
      await page.evaluate(
        () => (window as Window & { __bfcacheSentinel?: number }).__bfcacheSentinel,
      ),
    ).toBe(1);
  });

  test("third-party history hash/vignette pushState and popstate do not kick back to home", async ({
    page,
  }) => {
    await page.goto("/animes");
    await page.evaluate(() => {
      (window as Window & { __historySentinel?: number }).__historySentinel = 1;
      history.pushState({ ad: "vignette" }, "", "#google_vignette");
      history.back();
    });
    await page.waitForTimeout(200);
    expect(new URL(page.url()).pathname).toBe("/animes");
    expect(
      await page.evaluate(
        () => (window as Window & { __historySentinel?: number }).__historySentinel,
      ),
    ).toBe(1);
  });

  test("standalone mode restores last route on reopen but respects explicit Home clicks", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return origMatchMedia(query);
      };
    });

    await page.goto("/buscar?q=naruto");
    await expect(page.locator('input[name="q"]').first()).toHaveValue("naruto");
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    });
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("animesice:last-route") || "null"),
    );
    expect(saved?.path).toBe("/buscar?q=naruto");

    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/");
    await expect(page).toHaveURL(/\/buscar\?q=naruto$/);

    await page.goto("/rota-inexistente-pwa-check");
    await page.getByRole("link", { name: "Voltar à prateleira" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole("link", { name: /Ver todos os animes/ }).click();
    await expect(page).toHaveURL(/\/animes$/);
    expect(
      await page.evaluate(() => sessionStorage.getItem("animesice:explicit-home")),
    ).toBeNull();
    await expect
      .poll(async () =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem("animesice:last-route") || "null")?.path,
        ),
      )
      .toBe("/animes");

    await page.goto("/");
    await expect(page).toHaveURL(/\/animes$/);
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

    await expect(page.locator("#conteudo")).toBeVisible();
    await expect(page.locator("#descobrir")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /O que assistir hoje\?/ })).toBeVisible();
    await expect(page.locator('form[role="search"]')).toHaveAttribute("action", "/buscar");
    await expect(page.getByRole("link", { name: "Catálogo" }).first()).toHaveAttribute("href", "/animes");
    await expect(page.getByRole("link", { name: "Calendário" }).first()).toHaveAttribute("href", "/calendario");
    await expect(page.getByRole("link", { name: "Lançamentos" }).first()).toHaveAttribute("href", "/lancamentos");
    await expect(page.getByRole("heading", { name: "Hora do play." })).toBeVisible();
    await expect(page.getByRole("link", { name: /Ver todos os animes/ })).toHaveAttribute("href", "/animes");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro-pending");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /AnimesIce/);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  });

  test("landing directory exposes discovery paths", async ({ page }) => {
    await page.goto("/");
    const directory = page.locator("section").filter({ has: page.getByRole("heading", { name: "Explorar" }) });
    for (const href of ["/generos", "/lancamentos", "/top", "/calendario", "/biblioteca"]) {
      await expect(directory.locator(`a[href="${href}"]`)).toBeVisible();
    }
    await page.getByRole("link", { name: /Calendário/ }).first().click();
    await expect(page).toHaveURL(/\/calendario$/);
  });

  test("keeps the existing paginated catalog at /animes", async ({ page }) => {
    await page.goto("/animes");
    await expect(page.getByRole("heading", { level: 1, name: "Animes" })).toBeVisible();
  });

  test("search input is keyboard-accessible and navigates to /buscar", async ({ page }) => {
    await page.goto("/");
    const input = page.getByRole("searchbox", { name: "Buscar anime por título" });
    await input.focus();
    await page.keyboard.type("naruto");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/buscar\?q=naruto/);
  });

  test("skip link focuses main content with the keyboard", async ({ page }) => {
    await page.goto("/");
    const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
    await skip.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#conteudo")).toBeFocused();
  });

  test("landing remains usable at mobile widths with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto("/");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.getByRole("heading", { level: 2, name: /O que assistir hoje\?/ })).toBeVisible();
      const cta = await page.getByRole("link", { name: /Ver todos os animes/ }).boundingBox();
      expect(cta?.height).toBeGreaterThanOrEqual(44);
      expect(cta!.x + cta!.width).toBeLessThanOrEqual(width);
    }
  });

  test("landing keeps header navigation and search controls visible", async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const header = page.locator("header");
    for (const name of ["Catálogo", "Lançamentos", "Calendário"]) {
      const link = header.getByRole("link", { name });
      if (isMobile) await expect(link).toBeHidden();
      else await expect(link).toBeVisible();
    }
    await expect(header.getByRole("link", { name: "Entrar" })).toBeVisible();
    await expect(page.locator('form[role="search"]')).toBeVisible();
  });

  test("desktop directory remains usable after scrolling down", async ({ page, isMobile }) => {
    test.skip(isMobile, "Scroll layout check is reserved for desktop");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    const cta = page.getByRole("link", { name: /Ver todos os animes/ });
    await cta.scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Hora do play." })).toBeVisible();
    await expect(cta).toBeVisible();
    await expect(page.getByRole("link", { name: "Sobre" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Privacidade" })).toBeVisible();
  });
});

test.describe("landing without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("shows discovery and catalog links without hydration", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-route-loading]")).toBeHidden();
    await expect(page.locator("#conteudo")).toBeVisible();
    await expect(page.locator("#descobrir")).toBeVisible();
    await expect(page.locator('form[role="search"]')).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hora do play." })).toBeVisible();
    await expect(page.getByRole("link", { name: /Ver todos os animes/ })).toBeVisible();
  });
});

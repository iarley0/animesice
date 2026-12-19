import { expect, test } from "./fixtures";
import { blockAds, loginAs } from "./helpers";

test.describe("RustJX SSR, hidratação, SPA, SEO e segurança", () => {
  test("renderiza SSR completo sem JavaScript nas rotas principais", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    const cases: Array<[string, RegExp]> = [
      ["/", /AnimesIce/],
      ["/inicio", /Sua próxima história começa aqui/],
      ["/buscar?q=e2e", /Anime E2E 1/],
      ["/mangas/manga-qa-demo", /Mangá\s+QA\s+Demo/],
      ["/generos", /Ação/],
      ["/blog", /AnimesIce/],
      ["/top", /Top Animes/],
    ];

    for (const [path, pattern] of cases) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `status em ${path}`).toBe(200);
      await expect(page.locator("#root")).toContainText(pattern);
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    }

    await context.close();
  });

  test("hidrata sem erros e executa navegação client-side com histórico e foco", async ({ page }) => {
    await blockAds(page);
    const pageErrors: string[] = [];
    const navRequests: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("request", (req) => {
      if (req.headers()["accept"]?.includes("application/vnd.rustjx.page+json")) {
        navRequests.push(new URL(req.url()).pathname);
      }
    });

    await page.goto("/inicio");
    await expect(page.getByRole("heading", { name: "Sua próxima história começa aqui." })).toBeVisible();

    await page.locator('a[href="/generos"]').first().click();
    await expect(page).toHaveURL(/\/generos$/);
    await expect(page.getByRole("heading", { name: /Gêneros/ })).toBeVisible();
    expect(navRequests).toContain("/generos");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/generos$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole("heading", { name: "Sua próxima história começa aqui." })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  for (const path of ["/vip", "/doacoes"]) {
    const vip = path === "/vip";
    test(`mantém o PIX de ${path} se a primeira consulta de status falhar`, async ({ page }) => {
      await blockAds(page);
      await loginAs(page);
      const checkoutUrl = "https://example.test/pix";
      const api = vip ? "vip" : "donations";
      await page.route(`**/api/${api}/${vip ? "public" : "overview"}`, route => route.fulfill({
        json: vip ? {
          config: { paymentAvailable: true },
          plans: [{ packages: [{ id: "1", code: "vip", label: "VIP", priceCents: 2000, durationDays: 30 }] }],
        } : {
          config: { livePixAvailable: true, minAmountCents: 100, maxAmountCents: 5000, suggestedAmountsCents: [], featuredAmountCents: 2000, vipDays: 30 },
          latest: [], leaderboards: { week: [], month: [], year: [] },
        },
      }));
      await page.route(`**/api/${api}/checkout`, route => route.fulfill({
        json: { id: "pix1", amountCents: 2000, durationDays: 30, status: "PENDING", checkoutUrl },
      }));
      await page.route(`**/api/${api}/${vip ? "orders" : "tx"}/pix1`, route =>
        route.fulfill({ status: 503, json: {} }));

      await page.goto(path);
      const pay = page.getByRole("button", { name: vip ? /Pagar .* via PIX/i : /Gerar PIX/i });
      await pay.click();
      await expect(page).toHaveURL(`${path}?${vip ? "order" : "tx"}=pix1`);
      await expect(page.getByText("Falha temporária ao verificar o pagamento.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Abrir pagamento PIX" })).toHaveAttribute("href", checkoutUrl);
      await expect(pay).toHaveCount(0);
    });
  }

  test("expõe metadados SEO, feeds, imagem OG, redirects 308, 404 real e endpoints operacionais", async ({ request }) => {
    const health = await request.get("/healthz");
    expect(health.status()).toBe(200);
    expect(await health.text()).toBe("ok");

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Sitemap:");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toContain("xml");
    expect(await sitemap.text()).toContain("<urlset");

    const rss = await request.get("/blog/rss");
    expect(rss.status()).toBe(200);
    expect(rss.headers()["content-type"]).toContain("rss+xml");

    const og = await request.get("/animes/destaque-da-semana/opengraph-image");
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toBe("image/png");

    const img = await request.get("/api/image?url=/images/logo.png&w=64&q=80");
    expect(img.status()).toBe(200);
    expect(["image/png", "image/jpeg"]).toContain(img.headers()["content-type"]);

    const ssrf = await request.get("/api/image?url=https://127.0.0.1/x.png&w=64");
    expect(ssrf.status()).toBe(403);
    expect(ssrf.headers()["cache-control"]).toBe("no-store");

    const redirectLogin = await request.get("/login?next=/inicio", { maxRedirects: 0 });
    expect(redirectLogin.status()).toBe(308);
    expect(redirectLogin.headers()["location"]).toBe("/entrar?next=/inicio");

    const redirectSeason = await request.get("/animes/kimetsu-2nd-season?utm=1", { maxRedirects: 0 });
    expect(redirectSeason.status()).toBe(308);
    expect(redirectSeason.headers()["location"]).toBe("/animes/kimetsu-2?utm=1");

    const notFound = await request.get("/rota-que-nao-existe-404");
    expect(notFound.status()).toBe(404);
    expect(notFound.headers()["cache-control"]).toBe("no-store");
  });
});

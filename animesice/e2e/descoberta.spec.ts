import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Isole a integração externa e os modais globais ausentes no mock-backend.
  await page.route("https://al5sm.com/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.route("**/api/donations/modal", (route) =>
    route.fulfill({ json: { config: { modalEnabled: false } } }),
  );
  await page.route("**/api/vip/adblock-config", (route) => route.fulfill({ json: { mode: "off" } }));
});

test("a descoberta funciona por teclado e mantém o foco nas âncoras", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AnimesIce" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Pular para o conteúdo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  await page.keyboard.press("Tab");
  const catalog = page.getByRole("link", { name: "Explorar catálogo" });
  await expect(catalog).toBeFocused();
  await expect(catalog).toHaveAttribute("href", "/animes");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Surpreenda-me" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Descobrir mais" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#descobrir")).toBeFocused();
  await expect(page.getByRole("heading", { name: "O que assistir hoje?" })).toBeInViewport();
  await page.keyboard.press("Tab");
  const search = page.getByRole("searchbox");
  await expect(search).toBeFocused();
  await search.fill("teste de busca");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/buscar\?q=teste\+de\+busca/);
});

test("com movimento reduzido as capas podem ser escolhidas pelo teclado", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Pausar animações" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "AnimesIce" })).toHaveCSS("transform", "none");
  await expect(page.getByRole("region", { name: "AnimesIce" }).locator("canvas")).not.toHaveAttribute(
    "width",
    /.+/,
  );
  const shelf = page.getByRole("group", { name: "Animes em alta" });
  const current = shelf.locator("[aria-live] a");
  const first = await current.getAttribute("href");
  expect(first).toMatch(/^\/animes\//);
  const next = shelf.getByRole("button", { name: "Próximo anime" });
  await next.press("Enter");
  await expect(current).not.toHaveAttribute("href", first!);
  await expect(next).toBeFocused();
  await next.press("ArrowLeft");
  await expect(current).toHaveAttribute("href", first!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a abertura pode ser pausada e a câmera responde ao scroll nativo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const canvas = page.getByRole("region", { name: "AnimesIce" }).locator("canvas");
  await expect(canvas).toHaveAttribute("width", /^[1-9]\d*$/);
  const track = page.locator("audio");
  await expect(track).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Som ambiente" }).click();
  await expect(track).toHaveJSProperty("paused", false);
  await page.getByRole("button", { name: "Pausar animações" }).click();
  const resume = page.getByRole("button", { name: "Retomar animações" });
  await expect(resume).toBeVisible();
  const running = await page
    .getByRole("region", { name: "AnimesIce" })
    .evaluate((region) =>
      region
        .getAnimations({ subtree: true })
        .some((a) => a instanceof CSSAnimation && a.playState === "running"),
    );
  expect(running).toBe(false);
  const pixelsInWater = () =>
    canvas.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      return canvas.getContext("2d")!.getImageData(canvas.width / 2, canvas.height * 0.75, 1, 1).data[3];
    });
  await expect.poll(pixelsInWater).toBe(0);
  await resume.click();
  await expect.poll(pixelsInWater).toBe(255);
  await expect(track).toHaveJSProperty("paused", false);
  await page.evaluate(() => window.scrollTo(0, innerHeight * 0.17));
  await expect(page.getByRole("button", { name: "Som ambiente" })).toBeHidden();
  await expect(track).toHaveJSProperty("paused", true);
  await page.evaluate(() => window.scrollTo(0, innerHeight * 0.48));
  await expect
    .poll(() => canvas.evaluate((el) => el.getBoundingClientRect().width / innerWidth))
    .toBeGreaterThan(2);
  await page.evaluate(() => window.scrollTo(0, innerHeight));
  await expect(track).toHaveJSProperty("paused", true);
});

test("o som para ao sair da abertura em uma tela baixa com movimento reduzido", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const track = page.locator("audio");
  await page.getByRole("button", { name: "Som ambiente" }).click();
  await expect(track).toHaveJSProperty("paused", false);
  await page.getByRole("link", { name: "Descobrir mais" }).click();
  await expect(page.locator("#descobrir")).toBeFocused();
  await expect(track).toHaveJSProperty("paused", true);
});

test("a rolagem de foco alcança os controles em paisagem com movimento ativo", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "AnimesIce" }).locator("canvas")).toHaveAttribute(
    "width",
    /^[1-9]\d*$/,
  );
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  for (const name of ["Explorar catálogo", "Surpreenda-me", "Descobrir mais"]) {
    await page.keyboard.press("Tab");
    const link = page.getByRole("link", { name });
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.click({ trial: true });
  }
  await page.keyboard.press("Enter");
  await expect(page.locator("#descobrir")).toBeFocused();
});

test("o título cabe no celular mesmo se as fontes falharem", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\.woff2(\?|$)/, (route) => route.abort());
  await page.goto("/");
  const title = page.getByRole("heading", { name: "AnimesIce" });
  await expect(title).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(title.locator("span")).toBeInViewport({ ratio: 1 });
  await expect(title.locator("svg")).toBeInViewport({ ratio: 1 });
});

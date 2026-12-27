import type { BrowserContext, Locator, Page } from "@playwright/test";

/**
 * Helpers compartilhados dos specs e2e — rede de anúncios, mocks genéricos
 * do backend e sessão simulada. Escopam tudo ao backend mockado,
 * nunca à navegação do Next (3000).
 */
const mockBackendPort = process.env.MOCK_BACKEND_PORT || "3001";
const appPort = process.env.E2E_APP_PORT || "3000";
const appOrigin = new URL(process.env.PLAYWRIGHT_TEST_BASE_URL || `http://localhost:${appPort}`).origin;
const contextsWithAdBlocking = new WeakSet<BrowserContext>();

// Redes de anúncio bloqueadas para iframes não interceptarem cliques
// ("<div></div> intercepts pointer events") e tornarem o teste flaky.
// AdSense (pagead2/googlesyndication) e Monetag (al5sm) são abortados; sem
// AdBlockNotice não há sonda de rede a responder.
const AD_PATTERNS = [
  "**/al5sm.com/**",
  "**/pagead2.googlesyndication.com/**",
  "**/*.doubleclick.net/**",
  "**/fundingchoicesmessages.google.com/**",
  "**/n6wxm.com/**",
  "**/my.rtmark.net/**",
  "**/255md.com/**",
  /^https?:\/\/(?:www\.)?gptgirlfriend\.online\//,
  "**/ep1.adtrafficquality.google/**",
  "**/ep2.adtrafficquality.google/**",
  "**/static.cloudflareinsights.com/**",
];

/**
 * Bloqueia redes de anúncio — iframes de ads interceptam cliques
 * ("<div></div> intercepts pointer events") e tornam o teste flaky.
 */
export async function blockAds(page: Page) {
  const context = page.context();
  if (contextsWithAdBlocking.has(context)) return;

  // Page-only routes miss popups opened by an ad iframe. Keep navigation in
  // the app origin while allowing external media and image requests.
  await context.route("**/*", (route) => {
    const request = route.request();
    if (!request.isNavigationRequest()) return route.continue();
    const url = new URL(request.url());
    if ((url.protocol === "http:" || url.protocol === "https:") && url.origin !== appOrigin) {
      return route.abort();
    }
    return route.continue();
  });

  for (const pattern of AD_PATTERNS) {
    await context.route(pattern, (route) => route.abort());
  }
  contextsWithAdBlocking.add(context);
}

/** Mocks genéricos para chamadas que o layout/servidor possa fazer. */
export async function mockGeneric(page: Page) {
  for (const p of [
    "**/anime*",
    "**/episode/latest*",
    "**/anime/trending*",
    "**/anime/recently-added*",
  ]) {
    await page.route(p, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
    });
  }
}

/**
 * Clica em um elemento rolando-o antes para o CENTRO da viewport.
 *
 * O MobileTabBar (fixo na base, só <sm) cobre a borda inferior da tela no
 * mobile. Rolar até o centro mantém o alvo longe da barra fixa.
 *
 * Usa o clique real do Playwright depois do scroll. Isso preserva as checagens
 * de actionability e espera o elemento ficar estável, evitando disparar um
 * `element.click()` durante a hidratação do Next.
 */
export async function clickCentered(locator: Locator) {
  // `.first()` reproduz a semântica não-estrita do `page.click(selector)` —
  // os specs legados contam com "primeiro match" para seletores CSS.
  const target = locator.first();
  await target.scrollIntoViewIfNeeded();
  await target.click();
}

/**
 * Sessão simulada: cookie `role` (não-httpOnly) + /user/me — o mesmo
 * contrato que o AuthProvider do frontend espera.
 */
export async function loginAs(
  page: Page,
  options?: { role?: "USER" | "ADMIN" | "SUPERADMIN" },
) {
  const role = options?.role ?? "USER";
  await page.context().addCookies([
    { name: "role", value: role, url: appOrigin },
  ]);
  await page.route(
    new RegExp(`//localhost:${mockBackendPort}/(?:api/)?user/me$`),
    async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "viewer-1",
        email: "viewer@test.dev",
        name: "Viewer",
        userName: "viewer",
        avatar: null,
        bio: null,
        myAnimeList: null,
        role,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    });
    },
  );
}

/** Usuário simulado retornado por /user/me (consistente com loginAs). */
export const VIEWER = {
  id: "viewer-1",
  name: "Viewer",
  userName: "viewer",
};

import { expect, test, type Page } from "./fixtures";
import { blockAds, clickCentered } from "./helpers";

const isRealBackend = process.env.E2E_REAL_BACKEND === "1";
const appPort = process.env.E2E_APP_PORT || "3000";
const appOrigin = new URL(
  process.env.PLAYWRIGHT_TEST_BASE_URL || `http://localhost:${appPort}`,
).origin;
const mockBackendPort = process.env.MOCK_BACKEND_PORT || "3001";
const apiOrigin = new URL(
  process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL || `http://localhost:${mockBackendPort}/api`,
).origin;

/** Minimal valid 1x1 PNG (67 bytes) for real binary upload & reader rendering. */
const VALID_PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

type MockChapter = {
  id: string;
  number: number;
  title: string;
  language: string;
  pageCount: number;
  enabled: boolean;
  pages: Array<{ url: string; width: number; height: number }>;
};

type MockManga = {
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  author: string | null;
  artist: string | null;
  genres: string[];
  languages: string[];
  status: "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED";
  coverUrl: string;
  updatedAt: string;
  enabled: boolean;
  chapters: MockChapter[];
};

type MockSyncSettings = {
  enabled: boolean;
  intervalMinutes: number;
  blockedByEnv: boolean;
  running: boolean;
  lastRunAt: string | null;
  lastResult: { imported: number; skipped: number; failures: number } | null;
};

const defaultSyncSettings: MockSyncSettings = {
  enabled: true,
  intervalMinutes: 60,
  blockedByEnv: false,
  running: false,
  lastRunAt: null,
  lastResult: null,
};

function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

function expectSyncSettingsShape(settings: unknown) {
  expect(settings).toMatchObject({
    enabled: expect.any(Boolean),
    intervalMinutes: expect.any(Number),
    blockedByEnv: expect.any(Boolean),
    running: expect.any(Boolean),
  });
  const value = settings as MockSyncSettings;
  expect(Number.isInteger(value.intervalMinutes)).toBe(true);
  expect(value.lastRunAt === null || typeof value.lastRunAt === "string").toBe(true);
  expect(
    value.lastResult === null ||
      (typeof value.lastResult.imported === "number" &&
        typeof value.lastResult.skipped === "number" &&
        typeof value.lastResult.failures === "number"),
  ).toBe(true);
}

function makeFilePayload(name: string) {
  return {
    name,
    mimeType: "image/png",
    buffer: VALID_PNG_1X1,
  };
}

async function setupAdminMockRoutes(page: Page, state: { items: MockManga[]; lastFiles: string[] }) {
  await page.context().addCookies([{ name: "role", value: "ADMIN", url: appOrigin }]);
  await page.route(`${apiOrigin}/api/user/me`, (route) =>
    route.fulfill({
      json: {
        id: "qa-admin-1",
        email: "admin@test.dev",
        name: "QA Admin",
        userName: "qa_admin",
        role: "ADMIN",
        isVerified: true,
        avatar: null,
        profileCover: null,
        bio: null,
        myAnimeList: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    }),
  );

  await page.route(`${apiOrigin}/api/admin/mangas**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = req.method();

    if (method === "GET" && path === "/admin/mangas") {
      return route.fulfill({ json: state.items });
    }

    if (method === "POST" && path === "/admin/mangas") {
      const body = req.postDataJSON() as Partial<MockManga>;
      expect(body).not.toHaveProperty("credits");
      expect(body).not.toHaveProperty("sourceUrl");
      expect(body).not.toHaveProperty("license");
      const created: MockManga = {
        slug: String(body.slug || ""),
        title: String(body.title || ""),
        alternativeTitles: Array.isArray(body.alternativeTitles) ? body.alternativeTitles : [],
        synopsis: String(body.synopsis || ""),
        author: body.author ?? null,
        artist: body.artist ?? null,
        genres: Array.isArray(body.genres) ? body.genres : [],
        languages: Array.isArray(body.languages) ? body.languages : ["pt-BR"],
        status: body.status || "ONGOING",
        coverUrl: `${apiOrigin}/api/mangas/${body.slug}/cover`,
        updatedAt: new Date().toISOString(),
        enabled: true,
        chapters: [],
      };
      state.items = [created, ...state.items];
      return route.fulfill({ status: 201, json: created });
    }

    const availMatch = path.match(/^\/admin\/mangas\/([^/]+)\/availability$/);
    if (method === "PATCH" && availMatch) {
      const slug = decodeURIComponent(availMatch[1]!);
      const body = req.postDataJSON() as { enabled: boolean };
      state.items = state.items.map((m) => (m.slug === slug ? { ...m, enabled: body.enabled } : m));
      return route.fulfill({ json: state.items.find((m) => m.slug === slug) ?? {} });
    }

    const chAvailMatch = path.match(/^\/admin\/mangas\/([^/]+)\/chapters\/([^/]+)\/availability$/);
    if (method === "PATCH" && chAvailMatch) {
      const slug = decodeURIComponent(chAvailMatch[1]!);
      const id = decodeURIComponent(chAvailMatch[2]!);
      const body = req.postDataJSON() as { enabled: boolean };
      state.items = state.items.map((m) =>
        m.slug === slug
          ? {
              ...m,
              chapters: m.chapters.map((c) => (c.id === id ? { ...c, enabled: body.enabled } : c)),
            }
          : m,
      );
      return route.fulfill({ json: { id, enabled: body.enabled } });
    }

    const patchMangaMatch = path.match(/^\/admin\/mangas\/([^/]+)$/);
    if (method === "PATCH" && patchMangaMatch) {
      const slug = decodeURIComponent(patchMangaMatch[1]!);
      const body = req.postDataJSON() as Partial<MockManga>;
      state.items = state.items.map((m) => (m.slug === slug ? { ...m, ...body } : m));
      return route.fulfill({ json: state.items.find((m) => m.slug === slug) ?? {} });
    }

    const importMatch = path.match(/^\/admin\/mangas\/([^/]+)\/chapters$/);
    if (method === "POST" && importMatch) {
      const slug = decodeURIComponent(importMatch[1]!);
      const raw = req.postDataBuffer()?.toString("latin1") || "";
      const fileNames = [...raw.matchAll(/name="pages"; filename="([^"]+)"/g)].map((m) => m[1]!);
      state.lastFiles = fileNames;
      const numMatch = raw.match(/name="number"\r\n\r\n([^\r\n]+)/);
      const titleMatch = raw.match(/name="title"\r\n\r\n([^\r\n]+)/);
      const langMatch = raw.match(/name="language"\r\n\r\n([^\r\n]+)/);
      expect(raw).not.toContain('name="credits"');
      expect(raw).not.toContain('name="sourceUrl"');
      expect(raw).not.toContain('name="license"');
      const chNum = Number(numMatch?.[1] || "1");
      const lang = (langMatch?.[1] || "pt-BR").toLowerCase();
      const id = `${slug}:${chNum}:${lang}`;
      const newChapter: MockChapter = {
        id,
        number: chNum,
        title: titleMatch?.[1] || `Capítulo ${chNum}`,
        language: lang,
        pageCount: Math.max(1, fileNames.length),
        enabled: true,
        pages: (fileNames.length ? fileNames : ["1.png"]).map((_, idx) => ({
          url: `${apiOrigin}/api/mangas/${slug}/pages/${id}-${idx + 1}`,
          width: 800,
          height: 1200,
        })),
      };
      state.items = state.items.map((m) =>
        m.slug === slug
          ? {
              ...m,
              chapters: [...m.chapters.filter((c) => c.id !== id), newChapter].sort(
                (a, b) => a.number - b.number,
              ),
            }
          : m,
      );
      return route.fulfill({ status: 201, json: newChapter });
    }

    return route.continue();
  });
}

test.describe("Manga platform E2E", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await blockAds(page);
  });

  test("admin bloqueia usuário comum e impede acesso anônimo em /admin/mangas", async ({ page }) => {
    test.skip(isRealBackend, "Cobertura de gate simulado roda no harness de regressão");

    await page.goto("/admin/mangas");
    await expect(page.getByRole("heading", { name: "Administração de mangás" })).toHaveCount(0);

    await page.context().addCookies([{ name: "role", value: "USER", url: appOrigin }]);
    await page.route("**/user/me", (route) =>
      route.fulfill({
        json: {
          id: "qa-user",
          email: "reader@test.dev",
          name: "Reader",
          userName: "reader",
          role: "USER",
        },
      }),
    );

    await page.goto("/admin/mangas");
    await expect(page.getByRole("heading", { name: "Administração de mangás" })).toHaveCount(0);
  });

  test("admin cadastra mangá, ordena páginas numericamente, alterna disponibilidade e preserva layout mobile/desktop", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const state: { items: MockManga[]; lastFiles: string[] } = {
      items: [],
      lastFiles: [],
    };
    await setupAdminMockRoutes(page, state);

    await page.goto("/admin/mangas");
    await expect(page.getByRole("heading", { name: "Administração de mangás" })).toBeVisible();

    await page.getByLabel("Identificador (slug)").fill("manga-qa-demo");
    await page.getByLabel("Título", { exact: true }).fill("Mangá QA Demo");
    await page.getByLabel("Autor").fill("Autora QA");
    await page.getByLabel("Artista").fill("Artista QA");
    await page.getByLabel("Gêneros (separados por vírgula)").fill("Ação, Mistério");
    await page.getByLabel("Sinopse").fill("Sinopse inicial para validação de interface.");
    const createResponsePromise = page.waitForResponse(
      (response) =>
        response.url() === `${apiOrigin}/api/admin/mangas` &&
        response.request().method() === "POST",
    );
    await clickCentered(page.getByRole("button", { name: "Salvar metadados" }));
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("credits");
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("sourceUrl");
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("license");

    await expect(page.getByText("Metadados salvos.")).toBeVisible();
    await expect(page.getByLabel("Identificador (slug)")).toBeDisabled();

    // Seleciona arquivos fora de ordem (10.png, 2.png, 1.png) para validar ordenação numérica natural
    await page.locator('input[name="number"]').fill("1");
    await page.locator('input[name="title"]').fill("Prólogo");
    await page.locator('input[type="file"]').setInputFiles([
      makeFilePayload("10.png"),
      makeFilePayload("2.png"),
      makeFilePayload("1.png"),
    ]);

    await expect(page.getByText("3 páginas selecionadas: 1.png, 2.png, 10.png")).toBeVisible();
    await expect(page.getByAltText("Prévia da primeira página selecionada")).toBeVisible();

    await clickCentered(page.getByRole("button", { name: "Importar capítulo" }));
    await expect(page.getByText("Capítulo importado ou atualizado com sucesso.")).toBeVisible();
    expect(state.lastFiles).toEqual(["1.png", "2.png", "10.png"]);

    // Alterna disponibilidade de capítulo e título
    await clickCentered(page.getByRole("button", { name: "Desativar", exact: true }).first());
    await expect(page.getByText("Disponibilidade atualizada.")).toBeVisible();
    await clickCentered(page.getByRole("button", { name: "Desativar título" }));
    await expect(page.getByRole("button", { name: "Ativar título" })).toBeVisible();

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("leitor /mangas/[slug]/ler/[chapterId] carrega páginas em ordem e envia progresso com fallback acessível", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const progressUpdates: Array<{ chapterId: string; page: number }> = [];
    await page.context().addCookies([{ name: "role", value: "USER", url: appOrigin }]);
    await page.route(`${apiOrigin}/api/user/me`, (route) =>
      route.fulfill({
        json: {
          id: "qa-reader-1",
          email: "reader@test.dev",
          name: "Reader",
          userName: "reader",
          role: "USER",
        },
      }),
    );

    await page.route(`${apiOrigin}/api/mangas/manga-qa-demo`, (route) =>
      route.fulfill({
        json: {
          slug: "manga-qa-demo",
          title: "Mangá QA Demo",
          alternativeTitles: [],
          synopsis: "Sinopse QA",
          author: "Autora QA",
          artist: "Artista QA",
          genres: ["Ação"],
          languages: ["pt-BR"],
          status: "ONGOING",
          coverUrl: `${apiOrigin}/api/mangas/manga-qa-demo/cover`,
          updatedAt: "2026-12-10T00:00:00.000Z",
          chapters: [
            { id: "ch-1", number: 1, title: "Capítulo 1", language: "pt-BR", pageCount: 2 },
            { id: "ch-2", number: 2, title: "Capítulo 2", language: "pt-BR", pageCount: 2 },
          ],
        },
      }),
    );

    await page.route(`${apiOrigin}/api/me/mangas`, (route) => route.fulfill({ json: [] }));

    await page.route(`${apiOrigin}/api/mangas/manga-qa-demo/chapters/ch-1**`, (route) =>
      route.fulfill({
        json: {
          id: "ch-1",
          number: 1,
          title: "Capítulo 1",
          language: "pt-BR",
          pageCount: 2,
          pages: [
            { url: `${apiOrigin}/api/mangas/manga-qa-demo/pages/p-1`, width: 800, height: 1200 },
            { url: `${apiOrigin}/api/mangas/manga-qa-demo/pages/p-2`, width: 800, height: 1200 },
          ],
        },
      }),
    );

    await page.route(`${apiOrigin}/api/mangas/manga-qa-demo/pages/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/png",
        headers: { ETag: '"qa-etag-page"' },
        body: VALID_PNG_1X1,
      }),
    );

    await page.route(`${apiOrigin}/api/me/mangas/manga-qa-demo/progress`, async (route) => {
      if (route.request().method() === "PUT") {
        progressUpdates.push(route.request().postDataJSON() as { chapterId: string; page: number });
        return route.fulfill({
          status: 200,
          json: {
            manga: {
              slug: "manga-qa-demo",
              title: "Mangá QA Demo",
              alternativeTitles: [],
              synopsis: "Sinopse QA",
              author: "Autora QA",
              artist: "Artista QA",
              genres: ["Ação"],
              languages: ["pt-BR"],
              status: "ONGOING",
              coverUrl: `${apiOrigin}/api/mangas/manga-qa-demo/cover`,
              updatedAt: "2026-12-10T00:00:00.000Z",
            },
            favorite: false,
            following: false,
            progress: [
              {
                chapterId: "ch-1",
                page: progressUpdates.at(-1)?.page ?? 1,
                completed: (progressUpdates.at(-1)?.page ?? 1) >= 2,
                updatedAt: new Date().toISOString(),
              },
            ],
          },
        });
      }
      return route.continue();
    });

    const response = await page.goto("/mangas/manga-qa-demo/ler/ch-1");
    expect(response?.status()).toBeLessThan(500);

    const images = page.locator('img[src*="/mangas/"]');
    await expect(images).toHaveCount(2, { timeout: 10000 });
    await expect(images.first()).toBeVisible();
    const loadedCount = await images.evaluateAll(
      (els) => els.filter((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0).length,
    );
    expect(loadedCount).toBe(2);

    // Avança página e verifica envio de progresso autenticado e barra acessível
    await clickCentered(page.getByRole("button", { name: "Próxima página" }));
    await expect(page.getByText("Página 2 de 2")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Progresso do capítulo" })).toHaveAttribute(
      "aria-valuenow",
      "2",
    );
    await expect.poll(() => progressUpdates.at(-1)).toEqual({ chapterId: "ch-1", page: 2 });

    // Alterna para modo paginado e volta com botão acessível
    await page.getByLabel("Modo").selectOption("paged");
    await expect(images).toHaveCount(1);
    await clickCentered(page.getByRole("button", { name: "Página anterior" }));
    await expect(page.getByText("Página 1 de 2")).toBeVisible();

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("leitor com capítulo sem páginas mostra estado explícito, sem progresso e com volta à obra", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    await page.context().addCookies([{ name: "role", value: "USER", url: appOrigin }]);
    await page.route(`${apiOrigin}/api/user/me`, (route) =>
      route.fulfill({
        json: {
          id: "qa-reader-1",
          email: "reader@test.dev",
          name: "Reader",
          userName: "reader",
          role: "USER",
        },
      }),
    );

    await page.route(`${apiOrigin}/api/mangas/manga-qa-demo`, (route) =>
      route.fulfill({
        json: {
          slug: "manga-qa-demo",
          title: "Mangá QA Demo",
          alternativeTitles: [],
          synopsis: "Sinopse QA",
          author: "Autora QA",
          artist: "Artista QA",
          genres: ["Ação"],
          languages: ["pt-BR"],
          status: "ONGOING",
          coverUrl: `${apiOrigin}/api/mangas/manga-qa-demo/cover`,
          updatedAt: "2026-12-10T00:00:00.000Z",
          chapters: [
            { id: "ch-empty", number: 1, title: "Capítulo vazio", language: "pt-BR", pageCount: 0 },
          ],
        },
      }),
    );

    await page.route(`${apiOrigin}/api/me/mangas`, (route) => route.fulfill({ json: [] }));

    await page.route(`${apiOrigin}/api/mangas/manga-qa-demo/chapters/ch-empty**`, (route) =>
      route.fulfill({
        json: {
          id: "ch-empty",
          number: 1,
          title: "Capítulo vazio",
          language: "pt-BR",
          pageCount: 0,
          pages: [],
        },
      }),
    );

    const response = await page.goto("/mangas/manga-qa-demo/ler/ch-empty");
    expect(response?.status()).toBeLessThan(500);

    await expect(page.getByText("Este capítulo ainda não possui páginas.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Voltar para a obra" })).toHaveAttribute(
      "href",
      "/mangas/manga-qa-demo",
    );
    // Sem páginas não há barra/contador de progresso (nada de NaN/Infinity).
    await expect(page.getByRole("progressbar", { name: "Progresso do capítulo" })).toHaveCount(0);
    await expect(page.getByText("Página 1 de 0")).toHaveCount(0);

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("catálogo /mangas SSR renderiza obras, placeholder sem capa e filtros", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const res = await page.goto("/mangas");
    expect(res?.status()).toBe(200);

    await expect(page.getByRole("heading", { name: /Mangás/ })).toBeVisible();
    // F4a: filtros antes dos resultados no DOM (busca antes da primeira capa).
    const filtersBeforeCards = await page.evaluate(() => {
      const search = document.querySelector('input[name="q"]');
      const firstCard = document.querySelector('a[href^="/mangas/"]');
      if (!search || !firstCard) return false;
      return Boolean(
        search.compareDocumentPosition(firstCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
    expect(filtersBeforeCards).toBe(true);
    // first(): os cards do feed de capítulos recentes também linkam a obra.
    await expect(page.getByRole("link", { name: /Mangá QA Demo/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Obra Sem Capa/ })).toBeVisible();
    await expect(page.getByAltText("Capa indisponível para Obra Sem Capa")).toBeVisible();

    // Feed de capítulos recentes na visão padrão do catálogo (SSR mock-backend)
    await expect(
      page.getByRole("heading", { name: /Últimos capítulos de mangá/ }),
    ).toBeVisible();
    await expect(page.getByText("Cap. 2 — Segundo Ato")).toBeVisible();
    await expect(page.getByText("Cap. 1 — Prólogo")).toBeVisible();

    // Sem seção de leitura externa (BLEACH/VIZ/Shueisha removidos)
    await expect(page.getByRole("heading", { name: "Leitura oficial externa" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /VIZ/ })).toHaveCount(0);

    // Filtro por status oculta obra fora do status
    await page.getByLabel("Status da obra").selectOption("COMPLETED");
    await clickCentered(
      page
        .locator("form")
        .filter({ has: page.getByLabel("Status da obra") })
        .getByRole("button", { name: "Aplicar filtros" }),
    );
    await page.waitForURL(
      (url) => url.pathname === "/mangas" && url.searchParams.get("status") === "COMPLETED",
    );
    await expect(page.getByRole("link", { name: /Obra Sem Capa/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Mangá QA Demo/ })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Limpar filtros/ }).first(),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Leitura oficial externa" })).toHaveCount(0);
    // Com filtro ativo, o feed de capítulos recentes some da visão.
    await expect(
      page.getByRole("heading", { name: /Últimos capítulos de mangá/ }),
    ).toHaveCount(0);

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("home /inicio exibe Últimos capítulos de mangá com selo NOVO e link ao leitor", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const res = await page.goto("/inicio");
    expect(res?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: /Últimos capítulos de mangá/ }),
    ).toBeVisible();
    await expect(page.getByText("Cap. 2 — Segundo Ato")).toBeVisible();
    await expect(page.getByText("Cap. 1 — Prólogo")).toBeVisible();
    // Ambos publicados há < 7 dias no mock (3h e 2 dias): dois selos NOVO.
    await expect(page.getByText("Novo", { exact: true })).toHaveCount(2);

    const chapterLink = page.getByRole("link", { name: /Segundo Ato/ });
    await expect(chapterLink).toHaveAttribute(
      "href",
      /\/mangas\/manga-qa-demo\/ler\//,
    );

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("home /inicio exibe MangaHero (#1 popular) e Mangás em alta ranqueados antes de Últimos capítulos", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const res = await page.goto("/inicio");
    expect(res?.status()).toBe(200);

    // MangaHero: destaque = #1 de sort=popular no mock (Mangá QA Demo),
    // com sinopse e CTAs para a página da obra — nunca para um capítulo
    // fabricado (o payload do catálogo não traz chapterId).
    await expect(page.getByRole("heading", { name: "Mangá QA Demo" })).toBeVisible();
    await expect(
      page.getByText("Sinopse de exemplo para validação do catálogo e leitor de mangás."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Ler agora/ })).toHaveAttribute(
      "href",
      "/mangas/manga-qa-demo",
    );
    await expect(page.getByRole("link", { name: /Ver catálogo/ })).toHaveAttribute(
      "href",
      "/mangas",
    );

    // Mangás em alta: rail ranqueado 1..N (top 12 do popular) com badges.
    await expect(page.getByRole("heading", { name: /Mangás em alta/ })).toBeVisible();
    // Escopo na seção: a home também tem badges "Posição N" nos cards de anime.
    const trendingRail = page.locator('section[aria-labelledby="shelf-manga-trending"]');
    await expect(trendingRail.locator('[aria-label="Posição 1"]')).toBeVisible();
    await expect(trendingRail.locator('[aria-label="Posição 2"]')).toBeVisible();

    // Ordem do bloco de mangá na home: hero -> em alta -> últimos capítulos.
    const order = await page.evaluate(() => {
      const heads = [...document.querySelectorAll("h2")].map(
        (h) => h.textContent?.trim() ?? "",
      );
      const find = (t: string) => heads.findIndex((x) => x.includes(t));
      return [
        find("Mangá QA Demo"),
        find("Mangás em alta"),
        find("Últimos capítulos de mangá"),
      ];
    });
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(order[0]).toBeLessThan(order[1]!);
    expect(order[1]).toBeLessThan(order[2]!);

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);

    // Catálogo /mangas não ganha hero nem rail (só o feed F2 na visão padrão).
    await page.goto("/mangas");
    await expect(page.getByRole("heading", { name: /Mangás em alta/ })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Ler agora/ }),
    ).toHaveCount(0);
  });

  test("ContinueReadingRail usa progresso enriquecido: Cap. N, barra e % (página 1 de 2 = 50%)", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    await page.context().addCookies([{ name: "role", value: "USER", url: appOrigin }]);

    await page.goto("/mangas");
    await expect(page.getByText("Continue lendo")).toBeVisible();
    await expect(page.getByText(/Cap\. 2 · Página 1 · 50%/)).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: /Progresso de leitura de Mangá QA Demo/ }),
    ).toHaveAttribute("aria-valuenow", "50");

    // F4d: região rolável focável com snap no próprio container de overflow.
    const railRegion = page.getByRole("region", { name: "Continue lendo", exact: true });
    await expect(railRegion).toHaveAttribute("tabindex", "0");
    await expect(railRegion).toHaveClass(/snap-x/);

    // F4d: biblioteca logada repete barra/%/aba ativa (mesma entrada do mock).
    await page.goto("/biblioteca-mangas");
    await expect(
      page.getByRole("progressbar", { name: /Progresso de leitura de Mangá QA Demo/ }),
    ).toHaveAttribute("aria-valuenow", "50");
    await expect(
      page.getByRole("link", { name: "Continuar lendo" }),
    ).toHaveAttribute("href", /\/mangas\/manga-qa-demo\/ler\//);
    await expect(
      page.getByRole("button", { name: /Todos/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /Concluídos/ }).click();
    await expect(page.getByText("Nenhum mangá nesta aba.")).toBeVisible();
    await page.getByRole("button", { name: "Ver todos" }).click();
    await expect(
      page.getByRole("button", { name: /Todos/ }),
    ).toHaveAttribute("aria-pressed", "true");

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("detalhes /mangas/[slug] e biblioteca /biblioteca-mangas persistem favorito, acompanhamento e progresso como visitante", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    const res = await page.goto("/mangas/manga-qa-demo");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Mangá QA Demo" })).toBeVisible();

    // F4b: sem progresso, CTA primário começa no menor capítulo (id real do payload).
    await expect(page.getByRole("link", { name: "Começar leitura" })).toHaveAttribute(
      "href",
      /\/mangas\/manga-qa-demo\/ler\/manga-qa-demo%3A1%3Apt-br$/,
    );
    // F4b: chip de gênero usa a string crua codificada (backend casa ANY(genres) exato).
    await expect(
      page.locator('a[href="/mangas?genre=A%C3%A7%C3%A3o"]'),
    ).toBeVisible();
    // F4b: capítulos têm data pt-BR válida e selo Novo (<7 dias no mock), sem "Invalid Date".
    await expect(page.getByText("Invalid Date")).toHaveCount(0);
    const chapterTimes = page.locator("ol li a time");
    await expect(chapterTimes).toHaveCount(2);
    // <time> é coluna desktop (mobile mostra a data na meta empilhada): texto, não visibilidade.
    await expect(chapterTimes.first()).toHaveText(/de .* de \d{4}/);
    await expect(chapterTimes.first()).toHaveAttribute("dateTime", /.+/);
    await expect(page.locator("ol").getByText("Novo", { exact: true })).toHaveCount(2);

    await clickCentered(page.getByRole("button", { name: /Favoritar/ }));
    await expect(page.getByRole("button", { name: /Favorito/ })).toHaveAttribute("aria-pressed", "true");

    await clickCentered(page.getByRole("button", { name: /Acompanhar/ }));
    await expect(page.getByRole("button", { name: /Acompanhando/ })).toHaveAttribute("aria-pressed", "true");

    await page.getByText("Marcar capítulo como lido").click();
    await clickCentered(page.getByRole("button", { name: "Marcar capítulo 1 como lido" }));
    await expect(page.getByText("Capítulos lidos: 1")).toBeVisible();
    // F4b: linha vira Lido sem reload e o CTA primário vira "Reler último capítulo".
    await expect(page.locator("ol").getByText("Lido", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Reler último capítulo" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Reler último capítulo" }),
    ).toHaveAttribute("href", /\/ler\/manga-qa-demo%3A1%3Apt-br$/);

    await page.goto("/biblioteca-mangas");
    await expect(page.getByRole("heading", { name: "Biblioteca de mangás" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Mangá QA Demo" })).toBeVisible();
    await expect(page.getByText(/Favorito · Acompanhando/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Reler último capítulo" })).toBeVisible();

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test("detalhe F4b: progresso aberto de visitante mostra Continuar capítulo/página e obra sem capítulos não tem CTA", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    await page.addInitScript(() => {
      localStorage.setItem(
        "animesice:manga:guest",
        JSON.stringify([
          {
            manga: { slug: "manga-qa-demo", title: "Mangá QA Demo" },
            favorite: false,
            following: false,
            progress: [
              {
                chapterId: "manga-qa-demo:2:pt-br",
                page: 1,
                completed: false,
                updatedAt: new Date().toISOString(),
              },
            ],
          },
        ]),
      );
    });

    const res = await page.goto("/mangas/manga-qa-demo");
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole("link", { name: "Continuar capítulo 2, página 1" }),
    ).toHaveAttribute("href", /\/ler\/manga-qa-demo%3A2%3Apt-br$/);
    // Linha do capítulo em leitura mostra a página atual em vez de Novo/Lido.
    await expect(
      page.locator("ol").getByText("Página 1 de 2", { exact: true }),
    ).toBeVisible();

    // Obra sem capítulos: sem CTA primário/links de leitura, estado vazio compacto.
    const emptyRes = await page.goto("/mangas/manga-sem-capa");
    expect(emptyRes?.status()).toBe(200);
    await expect(
      page.getByText("Ainda não há capítulos disponíveis."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Começar leitura" })).toHaveCount(0);
    await expect(page.locator('a[href*="/ler/"]')).toHaveCount(0);
  });

  test("navegação detalhes -> leitor funciona com chapterId do contrato (<slug>:<number>:<lang>)", async ({
    page,
  }) => {
    test.skip(isRealBackend, "Teste mockado de regressão frontend; homologação real roda na suíte dedicada");

    await page.goto("/mangas/manga-qa-demo");
    await clickCentered(page.getByRole("link", { name: /Capítulo 1 — Prólogo/ }));
    await page.waitForURL("**/mangas/manga-qa-demo/ler/**");

    const images = page.locator('img[src*="/mangas/"]');
    await expect(images).toHaveCount(2, { timeout: 5000 });
  });

  test("Watchtower salva intervalo, executa mesmo pausado e bloqueia conflitos", async ({ page }) => {
    test.skip(isRealBackend, "Cobertura isolada do Watchtower roda com o mock habitual");

    await setupAdminMockRoutes(page, { items: [], lastFiles: [] });
    let settings = { ...defaultSyncSettings };
    const requests: Array<{ method: string; body?: unknown }> = [];
    await page.route(`${apiOrigin}/api/admin/mangas/sync/**`, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^\/api/, "");
      const method = request.method();
      if (path === "/admin/mangas/sync/settings" && method === "GET") {
        return route.fulfill({ json: settings });
      }
      if (path === "/admin/mangas/sync/settings" && method === "PATCH") {
        const body = request.postDataJSON() as { enabled?: unknown; intervalMinutes?: unknown };
        requests.push({ method, body });
        if (
          typeof body.enabled !== "boolean" ||
          !Number.isInteger(body.intervalMinutes) ||
          Number(body.intervalMinutes) < 15 ||
          Number(body.intervalMinutes) > 1440
        ) {
          return route.fulfill({ status: 400, json: { message: "Intervalo inválido" } });
        }
        settings = { ...settings, enabled: body.enabled, intervalMinutes: Number(body.intervalMinutes) };
        return route.fulfill({ json: settings });
      }
      if (path === "/admin/mangas/sync/run" && method === "POST") {
        const body = request.postDataJSON();
        requests.push({ method, body });
        if (JSON.stringify(body) !== "{}") {
          return route.fulfill({ status: 400, json: { message: "Body inválido" } });
        }
        if (settings.running || settings.blockedByEnv) {
          return route.fulfill({ status: 409, json: { message: "Execução indisponível" } });
        }
        settings = {
          ...settings,
          running: false,
          lastRunAt: "2026-12-12T12:00:00.000Z",
          lastResult: { imported: 2, skipped: 1, failures: 0 },
        };
        return route.fulfill({ json: settings });
      }
      return route.continue();
    });

    const getSettingsResponsePromise = page.waitForResponse(
      (response) => response.url() === `${apiOrigin}/api/admin/mangas/sync/settings` && response.request().method() === "GET",
    );
    await page.goto("/admin/mangas");
    const getSettingsResponse = await getSettingsResponsePromise;
    expect(getSettingsResponse.status()).toBe(200);
    expectSyncSettingsShape(await getSettingsResponse.json());
    const panel = page.getByRole("region", { name: "Watchtower de mangás" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("checkbox")).toBeChecked();
    await expect(panel.getByRole("spinbutton")).toHaveValue("60");
    await expect(panel.getByText("ainda não executado")).toBeVisible();

    const interval = panel.getByRole("spinbutton");
    const saveSettings = panel.getByRole("button", { name: "Salvar configuração" });
    for (const invalid of ["14", "1441", "60.5"]) {
      await interval.fill(invalid);
      expect(await interval.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(false);
      const requestCount = requests.length;
      await saveSettings.click();
      expect(requests).toHaveLength(requestCount);
    }
    await interval.fill("15");
    await panel.getByRole("checkbox").uncheck();
    const patchSettingsResponsePromise = page.waitForResponse(
      (response) => response.url() === `${apiOrigin}/api/admin/mangas/sync/settings` && response.request().method() === "PATCH",
    );
    await saveSettings.click();
    const patchSettingsResponse = await patchSettingsResponsePromise;
    expect(patchSettingsResponse.status()).toBe(200);
    expectSyncSettingsShape(await patchSettingsResponse.json());
    await expect(panel.getByText("Configuração do Watchtower salva.")).toBeVisible();
    expect(settings).toMatchObject({ enabled: false, intervalMinutes: 15 });

    const run = panel.getByRole("button", { name: "Executar agora" });
    await expect(run).toBeEnabled();
    const runResponsePromise = page.waitForResponse(
      (response) => response.url() === `${apiOrigin}/api/admin/mangas/sync/run` && response.request().method() === "POST",
    );
    await run.click();
    const runResponse = await runResponsePromise;
    expect(runResponse.status()).toBe(200);
    expect(runResponse.request().postDataJSON()).toEqual({});
    expectSyncSettingsShape(await runResponse.json());
    await expect(panel.getByText("Execução do Watchtower concluída.")).toBeVisible();
    await expect(panel.getByText("Resultado: 2 importados · 1 ignorados · 0 falhas")).toBeVisible();
    expect(requests).toContainEqual({ method: "POST", body: {} });

    settings = { ...settings, running: true };
    await panel.getByRole("button", { name: "Atualizar estado" }).click();
    await expect(run).toBeDisabled();
    const conflictResponse = await page.evaluate(async (url) => {
      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      return response.status;
    }, `${apiOrigin}/api/admin/mangas/sync/run`);
    expect(conflictResponse).toBe(409);
    settings = { ...settings, running: false, blockedByEnv: true };
    await panel.getByRole("button", { name: "Atualizar estado" }).click();
    await expect(run).toBeDisabled();
    await expect(panel.getByText(/bloqueada pela configuração do ambiente/)).toBeVisible();
    const blockedResponse = await page.evaluate(async (url) => {
      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      return response.status;
    }, `${apiOrigin}/api/admin/mangas/sync/run`);
    expect(blockedResponse).toBe(409);
  });

  test("Watchtower integra GET, PATCH e execução manual no backend QA local", async ({ page }) => {
    test.skip(!isRealBackend, "Requer E2E_REAL_BACKEND=1 com backend QA local");

    expect(isLoopback(new URL(process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL || `http://localhost:${mockBackendPort}/api`).hostname)).toBe(true);
    const adminEmail = process.env.E2E_ADMIN_EMAIL || "";
    const adminPassword = process.env.E2E_ADMIN_PASSWORD || "";
    expect(adminEmail).not.toBe("");
    expect(adminPassword).not.toBe("");

    const login = await page.request.post(`${apiOrigin}/api/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    });
    expect(login.status()).toBe(200);
    const settingsUrl = `${apiOrigin}/api/admin/mangas/sync/settings`;
    const initialResponse = await page.request.get(settingsUrl);
    expect(initialResponse.status()).toBe(200);
    const initial = (await initialResponse.json()) as MockSyncSettings;
    expect(typeof initial.enabled).toBe("boolean");
    expect(Number.isInteger(initial.intervalMinutes)).toBe(true);
    expect(initial.intervalMinutes).toBeGreaterThanOrEqual(15);
    expect(initial.intervalMinutes).toBeLessThanOrEqual(1440);
    expect(typeof initial.blockedByEnv).toBe("boolean");
    expect(typeof initial.running).toBe("boolean");
    expect(initial.lastRunAt === null || typeof initial.lastRunAt === "string").toBe(true);
    expect(
      initial.lastResult === null ||
        (typeof initial.lastResult.imported === "number" &&
          typeof initial.lastResult.skipped === "number" &&
          typeof initial.lastResult.failures === "number"),
    ).toBe(true);
    expect(initial.blockedByEnv).toBe(false);
    expect(initial.running).toBe(false);

    try {
      await page.goto("/admin/mangas");
      const panel = page.getByRole("region", { name: "Watchtower de mangás" });
      await expect(panel).toBeVisible();
      await expect(panel.getByRole("spinbutton")).toHaveValue(String(initial.intervalMinutes));
      await panel.getByRole("spinbutton").fill("15");
      await panel.getByRole("checkbox").uncheck();
      const patchResponsePromise = page.waitForResponse(
        (response) => response.url() === settingsUrl && response.request().method() === "PATCH",
      );
      await panel.getByRole("button", { name: "Salvar configuração" }).click();
      const patchResponse = await patchResponsePromise;
      expect(patchResponse.status()).toBe(200);
      expect(patchResponse.request().postDataJSON()).toEqual({ enabled: false, intervalMinutes: 15 });
      expectSyncSettingsShape(await patchResponse.json());
      await expect(panel.getByText("Configuração do Watchtower salva.")).toBeVisible();

      await expect(panel.getByRole("button", { name: "Executar agora" })).toBeEnabled();
      const runResponsePromise = page.waitForResponse(
        (response) => response.url() === `${apiOrigin}/api/admin/mangas/sync/run` && response.request().method() === "POST",
        { timeout: 120_000 },
      );
      await panel.getByRole("button", { name: "Executar agora" }).click();
      const runResponse = await runResponsePromise;
      expect(runResponse.request().postDataJSON()).toEqual({});
      expect([200, 201]).toContain(runResponse.status());
      const result = (await runResponse.json()) as MockSyncSettings;
      expect(result.lastRunAt).not.toBeNull();
      expect(result.lastResult).toEqual({
        imported: expect.any(Number),
        skipped: expect.any(Number),
        failures: expect.any(Number),
      });
      await expect(panel.getByText("Execução do Watchtower concluída.", { exact: true })).toBeVisible({ timeout: 120_000 });
    } finally {
      const restore = await page.request.patch(settingsUrl, {
        data: { enabled: initial.enabled, intervalMinutes: initial.intervalMinutes },
      });
      expect(restore.status()).toBe(200);
    }
  });

  test("homologação real Next+Nest sem mocks: /admin/mangas -> /mangas -> detalhes -> leitor", async ({
    page,
  }) => {
    test.skip(!isRealBackend, "Requer E2E_REAL_BACKEND=1 com NestJS + Postgres QA ativos");

    const adminEmail = process.env.E2E_ADMIN_EMAIL || "";
    const adminPassword = process.env.E2E_ADMIN_PASSWORD || "";
    expect(adminEmail.length).toBeGreaterThan(0);
    expect(adminPassword.length).toBeGreaterThan(0);

    // Login real via API para obter cookies HttpOnly reais no contexto do navegador
    const loginRes = await page.request.post(`${apiOrigin}/api/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    });
    expect(loginRes.status()).toBe(200);

    const runSlug = `qa-e2e-${Date.now().toString(36)}`;
    await page.goto("/admin/mangas");
    await expect(page.getByRole("heading", { name: "Administração de mangás" })).toBeVisible();

    await page.getByLabel("Identificador (slug)").fill(runSlug);
    await page.getByLabel("Título", { exact: true }).fill(`Obra E2E ${runSlug}`);
    await page.getByLabel("Gêneros (separados por vírgula)").fill("Ação");
    await page.getByLabel("Sinopse").fill("Teste real Next + Nest + Postgres.");
    const createResponsePromise = page.waitForResponse(
      (response) =>
        response.url() === `${apiOrigin}/api/admin/mangas` &&
        response.request().method() === "POST",
    );
    await clickCentered(page.getByRole("button", { name: "Salvar metadados" }));
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("credits");
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("sourceUrl");
    expect(createResponse.request().postDataJSON()).not.toHaveProperty("license");
    await expect(page.getByText("Metadados salvos.")).toBeVisible();

    await page.locator('input[name="number"]').fill("1");
    await page.locator('input[name="title"]').fill("Capítulo Real 1");
    await page.locator('input[type="file"]').setInputFiles([
      makeFilePayload("001.png"),
      makeFilePayload("002.png"),
    ]);
    await clickCentered(page.getByRole("button", { name: "Importar capítulo" }));
    await expect(page.getByText("Capítulo importado ou atualizado com sucesso.")).toBeVisible();

    // Catálogo SSR /mangas
    const catalogRes = await page.goto(`/mangas?q=${encodeURIComponent(runSlug)}`);
    expect(catalogRes?.status()).toBe(200);
    await expect(page.getByRole("link", { name: new RegExp(`Obra E2E ${runSlug}`) })).toBeVisible();

    // Detalhes SSR /mangas/[slug]
    await clickCentered(page.getByRole("link", { name: new RegExp(`Obra E2E ${runSlug}`) }));
    await page.waitForURL(`**/mangas/${runSlug}`);
    await expect(page.getByRole("heading", { name: `Obra E2E ${runSlug}` })).toBeVisible();

    const chapterLink = page.locator(`a[href^="/mangas/${runSlug}/ler/"]`).first();
    await expect(chapterLink).toBeVisible();
    await clickCentered(chapterLink);
    await page.waitForURL(`**/mangas/${runSlug}/ler/**`);

    const readerImages = page.locator(`img[src*="/mangas/${runSlug}/"]`);
    await expect(readerImages).toHaveCount(2, { timeout: 10000 });
    await expect(readerImages.first()).toBeVisible();
    const loadedCount = await readerImages.evaluateAll(
      (els) => els.filter((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0).length,
    );
    expect(loadedCount).toBe(2);

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);

    // Cleanup: desativa a obra criada nesta execução
    await page.goto("/admin/mangas");
    await page.locator("#manga-choice").selectOption(runSlug);
    await clickCentered(page.getByRole("button", { name: "Desativar título" }));
    await expect(page.getByRole("button", { name: "Ativar título" })).toBeVisible();
  });
});

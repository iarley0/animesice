import { expect, test, type Page } from "./fixtures";
import { blockAds } from "./helpers";

async function login(page: Page, role = "SUPERADMIN") {
  await blockAds(page);
  await page.context().addCookies([{ name: "role", value: role, url: "http://localhost" }]);
  await page.route("**/user/me", (route) =>
    route.fulfill({
      json: { id: "admin-1", name: "Admin", email: "admin@test.dev", role },
    }),
  );
}

test("Watchtower mostra os totais e distingue descoberta enfileirada de concluída", async ({ page }) => {
  await login(page);
  await page.route("**/admin/watchtower/status", (route) =>
    route.fulfill({
      json: {
        jobs: { PENDING: 32, DONE: 57, DEAD: 8 },
        sources: [],
        retryableJobs: [{ id: "job-1", type: "DISCOVER_SEASON", status: "DEAD" }],
      },
    }),
  );
  await page.route("**/admin/watchtower/jobs/job-1/retry", (route) => route.fulfill({ json: { ok: true } }));
  await page.route("**/admin/watchtower/discover?queue=true", (route) =>
    route.fulfill({ json: { queued: true } }),
  );
  await page.route("**/admin/watchtower/scan-all", (route) =>
    route.fulfill({ json: { scanned: 9, enqueued: 7 } }),
  );
  await page.route("**/admin/watchtower/sync-schedules", (route) => {
    const next = route.request().postDataJSON()?.afterId === "next";
    return route.fulfill({
      json: {
        synced: next
          ? { synced: 1, continued: false, nextAfterId: null }
          : { synced: 4, continued: true, nextAfterId: "next" },
      },
    });
  });
  await page.route("**/admin/watchtower/check/teste", (route) =>
    route.fulfill({ json: { anime: "Teste", enqueued: 2 } }),
  );
  await page.goto("/admin/watchtower");
  const cards = page.locator(".admin-stat");
  await expect(cards).toHaveText([/Pendentes32/, /Rodando0/, /Concluídos57/, /Falhados0/, /Mortos8/]);
  const result = page.getByRole("status");
  await page.getByRole("button", { name: /Reenfileirar DISCOVER_SEASON/ }).click();
  await expect(result).toContainText("Job job-1 reenfileirado.");
  await page.getByRole("button", { name: "Forçar descoberta" }).click();
  await expect(result).toContainText("Descoberta de temporada na fila");
  await page.getByRole("button", { name: "Escanear tudo" }).click();
  await expect(result).toContainText("9 analisado(s), 7 enfileirado(s)");
  await page.getByRole("button", { name: "Sincronizar" }).click();
  await expect(result).toContainText("4 anime(s) sincronizado(s). Há mais páginas");
  await page.getByRole("button", { name: "Continuar sincronização" }).click();
  await expect(result).toHaveText("Sync: 1 anime(s) sincronizado(s).");
  await page.getByLabel("Slug do anime").fill("teste");
  await page.getByRole("button", { name: "Forçar check" }).click();
  await expect(result).toContainText("Teste — 2 job(s)");
});

test("uma falha do AniList não é exibida como zero descobertas", async ({ page }) => {
  await login(page);
  await page.route("**/admin/watchtower/status", (route) => route.fulfill({ json: { jobs: {}, sources: [] } }));
  await page.route("**/admin/watchtower/discover**", (route) =>
    route.fulfill({
      status: 502,
      json: { message: "Falha ao consultar a temporada no AniList." },
    }),
  );
  await page.goto("/admin/watchtower");
  await page.getByRole("button", { name: "Forçar descoberta" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Falha ao consultar a temporada no AniList." }),
  ).toBeVisible();
});

test("ADMIN não requisita dados restritos ao SUPERADMIN", async ({ page }) => {
  await login(page, "ADMIN");
  const calls: string[] = [];
  page.on("request", (req) => {
    if (/\/admin\/(watchtower\/(status|reconciliations)|audit\/sensitive-access)/.test(req.url())) calls.push(req.url());
  });
  for (const path of ["/admin/watchtower", "/admin/auditoria", "/admin/reconciliacoes"]) {
    await page.goto(path);
    await expect(page.getByText("Acesso restrito a SUPERADMIN.")).toBeVisible();
  }
  expect(calls).toEqual([]);
});

test("reconciliação só permite selecionar candidatos locais", async ({ page }) => {
  await login(page);
  await page.route("**/admin/watchtower/reconciliations?*", (route) =>
    route.fulfill({
      json: {
        data: [
          { id: "ext", scopeKey: "source:schedule-sync:global", candidates: [{ externalId: "42" }] },
          { id: "local", scopeKey: "source:meusanimes:season:2", candidates: [{ id: " " }, { id: "s2" }] },
        ],
      },
    }),
  );
  await page.route("**/reconciliations/local/resolve-local", (route) => route.fulfill({ json: {} }));
  await page.route("**/reconciliations/ext/reject", (route) => route.fulfill({ json: {} }));
  await page.goto("/admin/reconciliacoes");
  await expect(page.getByText(/Revisão externa/)).toBeVisible();
  const select = page.getByRole("button", { name: "Selecionar candidato" });
  await expect(select).toHaveCount(1);
  const approveRequest = page.waitForRequest("**/reconciliations/local/resolve-local");
  await select.click();
  expect((await approveRequest).postDataJSON()).toEqual({ candidateAnimeId: "s2" });
  const rejectRequest = page.waitForRequest("**/reconciliations/ext/reject");
  await page.getByRole("button", { name: "Rejeitar" }).first().click();
  expect((await rejectRequest).method()).toBe("POST");
});

test("edição e exclusão preservam a temporada selecionada", async ({ page }) => {
  await login(page);
  const calls: string[] = [];
  await page.route("**/admin/episode/teste/1**", (route) => {
    const req = route.request();
    if (req.resourceType() === "document") return route.continue();
    calls.push(req.method() + new URL(req.url()).search);
    return route.fulfill({ json: { number: 1, season: 2, anime: { title: "Teste" } } });
  });
  await page.goto("/admin/episode/teste/1?season=2");
  await expect(page.getByRole("button", { name: "Salvar alterações" })).toBeVisible();
  expect(calls).toEqual(["GET?season=2"]);
  await expect(page.getByText("Upload de vídeo (Supabase)")).toHaveCount(0);
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByText("Alterações salvas.")).toBeVisible();
  await page.getByRole("button", { name: "Deletar este episódio" }).click();
  await expect(page.getByText(/Confirmar exclusão.*T2.*EP 1/)).toBeVisible();
  await page.getByRole("button", { name: "Excluir definitivamente" }).click();
  await expect.poll(() => calls).toEqual(["GET?season=2", "PATCH?season=2", "DELETE?season=2"]);
});

test("busca do catálogo ignora a resposta atrasada de uma consulta anterior", async ({ page }) => {
  await login(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/admin/animes?**", async (route) => {
    const search = new URL(route.request().url()).searchParams.get("search");
    if (!search) await pending;
    const slug = search || "antigo";
    await route.fulfill({
      json: {
        data: [{ id: slug, title: slug, slug, _count: { episodes: 0 } }],
        meta: { total: 1, page: 1, totalPages: 1 },
      },
    });
  });
  const initial = page.waitForRequest("**/admin/animes?**");
  await page.goto("/admin/catalogo");
  await initial;
  await page.getByLabel("Buscar por título ou slug").fill("novo");
  const link = page.getByRole("link", { name: "novo", exact: true });
  await expect(link).toBeVisible();
  const response = page.waitForResponse("**/admin/animes?**");
  release();
  await response;
  await expect(link).toHaveAttribute("href", "/admin/edit/novo");
});

test("ADMIN não recebe opções de promoção para SUPERADMIN", async ({ page }) => {
  await login(page, "ADMIN");
  await page.route("**/settings/admin/users?**", (route) =>
    route.fulfill({
      json: {
        data: [
          { id: "super", role: "SUPERADMIN", email: "super@test.dev" },
          { id: "viewer", role: "USER", email: "viewer@test.dev" },
        ],
        meta: { total: 2, page: 1, totalPages: 1 },
      },
    }),
  );
  await page.goto("/admin/usuarios");
  await expect(
    page.locator("tr").filter({ hasText: "super@test.dev" }).getByRole("button", { name: "Cargo" }),
  ).toBeDisabled();
  await page.locator("tr").filter({ hasText: "viewer@test.dev" }).getByRole("button", { name: "Cargo" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Super Admin" })).toHaveCount(0);
});

test("o cadastro encaminha a temporada ao editor do episódio criado", async ({ page }) => {
  await login(page);
  await page.route("**/admin/anime/teste", (route) => route.fulfill({ json: { slug: "teste", title: "Teste" } }));
  await page.route("**/admin/episode/teste", (route) => route.fulfill({ json: route.request().postDataJSON() }));
  await page.goto("/admin/create-episode/teste");
  await page.getByLabel("Temporada *").fill("3");
  await page.getByLabel("Número do episódio *").fill("2");
  await page.getByRole("button", { name: "Criar episódio" }).click();
  await expect(page.getByRole("link", { name: "editar episódio" })).toHaveAttribute(
    "href",
    "/admin/episode/teste/2?season=3",
  );
});

test("a auditoria mantém os registros da aba ativa ao interromper uma consulta", async ({ page }) => {
  await login(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/admin/audit/sensitive-access?**", async (route) => {
    await pending;
    await route.fulfill({ json: [] });
  });
  await page.route("**/admin/audit/mutations?**", (route) =>
    route.fulfill({
      json: [{ id: "1", action: "UPDATE_ROLE", resourceType: "User", resourceId: "target", status: "FAILED" }],
    }),
  );
  const initial = page.waitForRequest("**/admin/audit/sensitive-access?**");
  await page.goto("/admin/auditoria");
  await initial;
  await page.getByRole("button", { name: "Mutações (CRUD)" }).click();
  release();
  const row = page.locator("tr").filter({ hasText: "UPDATE_ROLE" });
  await expect(row).toContainText("target");
  await expect(row).toContainText("Falhou");
});

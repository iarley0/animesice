import { expect, test } from "./fixtures";
import { loginAs } from "./helpers";

test("revoga as outras sessões após confirmação e abre o retorno do pedido", async ({
  page,
}) => {
  await loginAs(page);
  const now = new Date().toISOString();
  const devices = ["Celular", "Desktop"].map((userAgent, index) => ({
    id: String(index),
    userAgent,
    ip: "127.0.0.1",
    createdAt: now,
    lastActivityAt: now,
    isCurrent: index === 0,
  }));
  await page.route("**/api/auth/sessions", (route) =>
    route.fulfill({ json: devices }),
  );
  await page.route("**/api/auth/sessions/others", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await page.route("**/api/comunidade/me/envios", (route) =>
    route.fulfill({
      json: [
        {
          id: "pedido",
          title: "Neve",
          kind: "Pedido",
          status: "COMPLETED",
          createdAt: now,
          updatedAt: now,
          adminNote: "Episódios disponíveis.",
        },
      ],
    }),
  );
  await page.goto("/configuracoes#submission-pedido");
  await expect(page.locator("#submission-pedido")).toContainText(
    "Episódios disponíveis.",
  );
  await expect(
    page.getByText("Outro dispositivo", { exact: false }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  const revocation = page.waitForRequest(
    (request) =>
      request.url().endsWith("/auth/sessions/others") &&
      request.method() === "DELETE",
  );
  await page.getByRole("button", { name: "Encerrar outras sessões" }).click();
  await revocation;
  await expect(
    page.getByText("Outro dispositivo", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByText("Esta sessão", { exact: false })).toBeVisible();
});

test("cria uma lista pública a partir do sorteio e adiciona o anime escolhido", async ({
  page,
}) => {
  await loginAs(page);
  await page.route("**/api/anime/random*", (route) =>
    route.fulfill({
      json: {
        id: "anime-1",
        title: "Neve",
        slug: "neve",
        status: "FINALIZADO",
        audio: "LEGENDADO",
        format: "TV",
        genres: [],
        episodes: [],
      },
    }),
  );
  await page.route("**/api/community-lists/me*", (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route("**/api/community-lists", (route) =>
    route.fulfill({
      json: {
        id: "nova",
        slug: "inverno",
        title: "Inverno",
        _count: { items: 0 },
        items: [],
      },
    }),
  );
  const pending = Promise.withResolvers<void>();
  await page.route("**/api/community-lists/inverno/items", async (route) => {
    await pending.promise;
    await route.fulfill({
      json: {
        id: "nova",
        slug: "inverno",
        title: "Inverno",
        _count: { items: 1 },
        items: [{ anime: { id: "anime-1" } }],
      },
    });
  });
  await page.goto("/aleatorio");
  await expect(
    page.getByRole("checkbox", { name: "Fora das minhas listas" }),
  ).toBeVisible();
  const trigger = page.getByRole("button", { name: "Adicionar à lista" });
  await expect(trigger).toHaveCount(1);
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Adicionar à lista" });
  await dialog.getByPlaceholder("Nome da lista").fill("Inverno");
  const item = page.waitForRequest("**/api/community-lists/inverno/items");
  await dialog.getByPlaceholder("Nome da lista").press("Enter");
  expect((await item).postDataJSON()).toEqual({ animeId: "anime-1" });
  const row = dialog.getByRole("button", { name: /Inverno/ });
  await expect(row).toBeDisabled();
  await expect(row).toHaveAttribute("aria-busy", "true");
  pending.resolve();
  await expect(row).toContainText("Adicionado");
  await expect(row).toBeDisabled();
  await expect(dialog.getByRole("status")).toHaveText(
    "Lista criada e título adicionado.",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Nas listas/ })).toBeFocused();
});

test("lista pessoal preserva os campos não editados, confirma o status e permite remover", async ({
  page,
}) => {
  await loginAs(page);
  await page.route("**/api/user-anime-list/lista-e2e/check", (route) =>
    route.fulfill({ json: { inList: true, status: "WATCHING" } }),
  );
  await page.route("**/api/user-anime-list/lista-e2e", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto("/animes/lista-e2e");
  const watching = page.getByRole("button", { name: /Assistindo/ });
  await watching.click();
  const modal = page.getByRole("dialog", { name: "Editar lista pessoal" });
  await modal.getByLabel("Status").selectOption("COMPLETED");
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await watching.click();
  await expect(modal.getByLabel("Status")).toHaveValue("WATCHING");
  await modal.getByLabel("Status").selectOption("COMPLETED");
  const save = page.waitForRequest("**/api/user-anime-list/lista-e2e");
  await modal.getByRole("button", { name: "Salvar" }).click();
  expect((await save).postDataJSON()).toEqual({ status: "COMPLETED" });
  await page.getByRole("button", { name: /Concluído/ }).click();
  await modal.getByRole("button", { name: "Remover" }).click();
  const confirm = page.getByRole("dialog", {
    name: "Remover da lista pessoal?",
  });
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await expect(modal.getByLabel("Status")).toHaveValue("COMPLETED");
  await modal.getByRole("button", { name: "Remover" }).click();
  const removal = page.waitForRequest("**/api/user-anime-list/lista-e2e");
  await confirm.getByRole("button", { name: "Confirmar remoção" }).click();
  expect((await removal).method()).toBe("DELETE");
  await expect(
    page.getByRole("button", { name: "Lista pessoal", exact: true }),
  ).toBeVisible();
});

test("ação do card mantém a página e permite repetir uma inclusão que falhou", async ({
  page,
}) => {
  await loginAs(page);
  const anime = {
    id: "anime-1",
    slug: "neve",
    title: "Neve",
    audio: "LEGENDADO",
    status: "FINALIZADO",
    views: 5,
    score: 5,
    additions: 0,
    comments: 0,
  };
  const list = {
    id: "lista-1",
    slug: "inverno",
    title: "Inverno",
    items: [],
    _count: { items: 0 },
  };
  await page.route("**/api/anime/tendencias*", (route) =>
    route.fulfill({ json: { data: [anime], weights: {} } }),
  );
  await page.route("**/api/community-lists/me*", (route) =>
    route.fulfill({ json: { data: [list] } }),
  );
  let attempts = 0;
  await page.route("**/api/community-lists/inverno/items", (route) => {
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 400, json: { message: "Tente outra vez." } })
      : route.fulfill({
          json: { ...list, items: [{ anime }], _count: { items: 1 } },
        });
  });
  await page.goto("/tendencias");
  const trigger = page.getByRole("button", { name: /Adicionar à lista.*Neve/ });
  await expect(trigger).toHaveCSS("cursor", "pointer");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Adicionar à lista" });
  const row = dialog.getByRole("button", { name: /Inverno/ });
  await row.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await row.click();
  await expect(row).toContainText("1 título");
  await expect(row).toBeDisabled();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(page).toHaveURL(/\/tendencias$/);
  expect(attempts).toBe(2);
});

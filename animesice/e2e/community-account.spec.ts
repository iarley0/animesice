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
      },
    }),
  );
  await page.route("**/api/community-lists/inverno/items", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto("/aleatorio");
  await page.getByRole("button", { name: "Adicionar à lista" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Adicionar à lista" });
  await dialog.getByPlaceholder("Nome da lista").fill("Inverno");
  const item = page.waitForRequest("**/api/community-lists/inverno/items");
  await dialog.getByRole("button", { name: "Criar", exact: true }).click();
  expect((await item).postDataJSON()).toEqual({ animeId: "anime-1" });
  await expect(dialog.getByRole("status")).toHaveText(
    "Lista criada e título adicionado.",
  );
});

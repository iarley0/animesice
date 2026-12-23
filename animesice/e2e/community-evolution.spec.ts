import { expect, test } from "./fixtures";
import { loginAs } from "./helpers";

test("Outro exclui o resultado anterior e mostra estado vazio", async ({
  page,
}) => {
  await page.route("**/api/genre", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/anime/random*", (route) =>
    route.fulfill({
      json: route.request().url().includes("excludeIds=first")
        ? null
        : {
            id: "first",
            title: "Neve",
            slug: "neve",
            status: "FINALIZADO",
            genres: [],
            episodes: [{ number: 1 }],
            audio: "LEGENDADO",
            format: "TV",
          },
    }),
  );
  await page.goto("/aleatorio");
  await expect(
    page.getByRole("link", { name: "Assistir", exact: true }),
  ).toHaveAttribute("href", "/animes/neve/1");
  await page.getByRole("button", { name: "Outro", exact: true }).click();
  await expect(page.getByText(/Nenhum novo título/)).toBeVisible();
});

test("listas, ranking, tendências e salas orientam visitantes", async ({
  page,
}) => {
  for (const [url, text] of [
    ["/comunidade/listas", "Nenhuma lista encontrada."],
    ["/comunidade/ranking", "Como ganhar XP"],
    ["/tendencias", "Como calculamos a tendência?"],
    ["/sala", "Entrar por código"],
  ] as const) {
    await page.goto(url);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
});

test("listas sincronizam filtro de tag pela URL e diferenciam vazio filtrado", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route("**/api/community-lists?*", (route) => {
    requests.push(route.request().url());
    return route.fulfill({
      json: {
        data: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
      },
    });
  });
  await page.goto("/comunidade/listas?tag=acao");
  await expect(page.getByLabel("Tag")).toHaveValue("acao");
  await expect(page.getByText("Nenhuma lista encontrada.")).toBeVisible();
  expect(requests.some((u) => u.includes("tag=acao"))).toBe(true);
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByLabel("Tag")).toHaveValue("");

  await page.route("**/api/community-lists/minha-lista", (route) =>
    route.fulfill({
      json: {
        id: "list-1",
        slug: "minha-lista",
        title: "Favoritos de Ação",
        description: null,
        isPublic: true,
        isCollaborative: false,
        views: 10,
        tags: ["acao"],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ownerId: "u1",
        owner: { id: "u1", name: "Ana", userName: "ana", avatar: null },
        _count: { items: 1, likes: 0, saves: 0 },
        collaborators: [],
        liked: false,
        saved: false,
        canEdit: false,
        items: [
          {
            id: "item-1",
            order: 0,
            note: null,
            addedById: "u1",
            createdAt: new Date().toISOString(),
            anime: {
              id: "anime-1",
              slug: "neve",
              title: "Neve",
              coverImage: null,
              format: "TV",
              audio: "LEGENDADO",
              rating: 9,
              episodeCount: 12,
            },
          },
        ],
      },
    }),
  );
  await page.goto("/comunidade/listas/minha-lista");
  await expect(page.getByRole("link", { name: "#acao" })).toHaveAttribute(
    "href",
    "/comunidade/listas?tag=acao",
  );
  await page.getByRole("button", { name: "Filme", exact: true }).click();
  await expect(
    page.getByText("Nenhum título corresponde ao filtro selecionado."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mostrar todos" }).click();
  await expect(page.getByText("Neve", { exact: true })).toBeVisible();
});

test("notificação não lida marca leitura e segue deepLink", async ({
  page,
}) => {
  await loginAs(page);
  await page.route("**/api/notification?*", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: "notif-1",
            userId: "u1",
            type: "NEW_FOLLOW",
            title: "Ana começou a seguir você",
            body: null,
            linkUrl: "/fallback",
            deepLink: "/usuarios/ana",
            actorId: "ana",
            read: false,
            createdAt: new Date().toISOString(),
          },
        ],
        unreadCount: 1,
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
    }),
  );
  await page.route("**/api/notification/notif-1/read", (route) =>
    route.fulfill({ json: { id: "notif-1", read: true } }),
  );
  await page.goto("/notificacoes");
  const markReq = page.waitForRequest(
    (req) =>
      req.url().endsWith("/notification/notif-1/read") &&
      req.method() === "PATCH",
  );
  await page.getByRole("link", { name: /Ana começou a seguir você/ }).click();
  await markReq;
  await expect(page).toHaveURL(/\/usuarios\/ana$/);
});

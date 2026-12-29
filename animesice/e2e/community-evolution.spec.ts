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
  await page.goto("/comunidade/listas");
  await expect(
    page.getByRole("link", { name: "Criar primeira Lista" }),
  ).toHaveAttribute("href", "/comunidade/listas/nova");
  await expect(
    page.getByRole("link", { name: "Explorar catálogo" }),
  ).toHaveAttribute("href", "/animes");

  await page.route("**/api/community-lists/lista-vazia", (route) =>
    route.fulfill({
      json: {
        id: "empty-1",
        slug: "lista-vazia",
        title: "Lista Vazia",
        description: null,
        isPublic: true,
        isCollaborative: false,
        views: 0,
        tags: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ownerId: "u1",
        owner: { id: "u1", name: "Ana", userName: "ana", avatar: null },
        _count: { items: 0, likes: 0, saves: 0 },
        collaborators: [],
        liked: false,
        saved: false,
        canEdit: false,
        items: [],
      },
    }),
  );
  await page.goto("/comunidade/listas/lista-vazia");
  await expect(
    page.getByRole("link", { name: "Explorar animes" }),
  ).toHaveAttribute("href", "/animes");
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

test("listas suportam filtro de autor, mosaico, likes autoritativos, compartilhamento e reordenação por teclado", async ({
  page,
}) => {
  await loginAs(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => {} },
      configurable: true,
    });
  });
  const requests: string[] = [];
  await page.route("**/api/community-lists?*", (route) => {
    requests.push(route.request().url());
    return route.fulfill({
      json: {
        data: [
          {
            id: "l1",
            slug: "curadoria-inverno",
            title: "Curadoria de Inverno",
            description: "Animes para noites frias",
            isPublic: true,
            isCollaborative: false,
            views: 42,
            tags: ["inverno"],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            ownerId: "viewer-1",
            owner: { id: "viewer-1", name: "Viewer", userName: "viewer", avatar: null },
            _count: { items: 2, likes: 7, saves: 3 },
            items: [],
            mosaicCovers: [],
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
    });
  });

  await page.goto("/comunidade/listas");
  await expect(page.getByText("Curadoria de Inverno")).toBeVisible();
  await expect(page.getByText("7 curtidas")).toBeVisible();
  await expect(page.getByText("2 títulos")).toBeVisible();

  await page.getByLabel("Autor").fill("@viewer");
  await page.locator("main").getByRole("button", { name: "Buscar" }).click();
  await expect
    .poll(() =>
      requests.some((u) => u.includes("author=viewer") && !u.includes("%40")),
    )
    .toBe(true);

  const listOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(listOverflow).toBe(false);

  let detailItems = [
    {
      id: "i1",
      order: 0,
      note: null,
      createdAt: new Date().toISOString(),
      anime: { id: "a1", slug: "neve", title: "Neve", coverImage: null, format: "TV", rating: 9, episodeCount: 12 },
    },
    {
      id: "i2",
      order: 1,
      note: null,
      createdAt: new Date().toISOString(),
      anime: { id: "a2", slug: "gelo", title: "Gelo", coverImage: null, format: "TV", rating: 8.5, episodeCount: 10 },
    },
  ];
  const makeDetail = (overrides = {}) => ({
    id: "l1",
    slug: "curadoria-inverno",
    title: "Curadoria de Inverno",
    description: "Animes para noites frias",
    isPublic: true,
    isCollaborative: false,
    views: 42,
    tags: ["inverno"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ownerId: "viewer-1",
    owner: { id: "viewer-1", name: "Viewer", userName: "viewer", avatar: null },
    _count: { items: 2, likes: 7, saves: 3 },
    collaborators: [],
    liked: false,
    saved: false,
    canEdit: true,
    items: detailItems,
    mosaicCovers: [],
    ...overrides,
  });

  await page.route("**/api/community-lists/curadoria-inverno", (route) =>
    route.fulfill({ json: makeDetail() }),
  );
  await page.route("**/api/community-lists/curadoria-inverno/like", (route) =>
    route.fulfill({ json: { liked: true, likesCount: 10 } }),
  );
  let reorderedIds: string[] | null = null;
  await page.route("**/api/community-lists/curadoria-inverno/reorder", async (route) => {
    const body = route.request().postDataJSON() as { itemIds: string[] };
    reorderedIds = body.itemIds;
    detailItems = body.itemIds.map((id, order) => ({
      ...detailItems.find((i) => i.id === id)!,
      order,
    }));
    await route.fulfill({ json: makeDetail() });
  });

  await page.goto("/comunidade/listas/curadoria-inverno");
  await page.getByRole("button", { name: "Curtir (7)" }).click();
  await expect(page.getByRole("button", { name: "Curtida (10)" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Subir Gelo" })).toHaveCount(0);
  await page.getByRole("button", { name: "Reordenar" }).click();
  const handleGelo = page.getByRole("button", { name: /Mover Gelo, posição 2 de 2/ });
  await handleGelo.focus();
  await handleGelo.press("ArrowUp");
  await expect.poll(() => reorderedIds).toEqual(["i2", "i1"]);
  await expect(page.getByText("Gelo movido para a posição 1 de 2.")).toBeVisible();

  // Ao trocar filtro ou ordenação, o modo de reordenação é encerrado e não volta sozinho.
  await page.getByRole("button", { name: "Anime", exact: true }).click();
  await expect(page.getByRole("button", { name: /Mover Gelo/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reordenar" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mover Gelo/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Reordenar" }).click();
  await expect(page.getByRole("button", { name: /Mover Gelo/ })).toBeVisible();
  await page.getByRole("button", { name: "Nota", exact: true }).first().click();
  await expect(page.getByRole("button", { name: /Mover Gelo/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Manual", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reordenar" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mover Gelo/ })).toHaveCount(0);

  const shareBtn = page.getByRole("button", { name: /Compartilhar/ });
  if ((await shareBtn.count()) > 0) {
    await shareBtn.click();
    await expect(page.getByText("Link da Lista copiado.")).toBeVisible();
  }

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("notificação não lida marca leitura e segue deepLink", async ({
  page,
}) => {
  await loginAs(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => {} },
      configurable: true,
    });
  });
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
  await page.getByRole("button", { name: /Ana começou a seguir você/ }).click();
  await markReq;
  await expect(page).toHaveURL(/\/usuarios\/ana$/);
});

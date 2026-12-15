import { test, expect } from "./fixtures";
import { blockAds, loginAs, VIEWER } from "./helpers";

const card = {
  id: "owned-a", condition: 0.04, foil: "NORMAL", edition: 1, value: 100,
  obtainedAt: "2026-09-11T00:00:00Z", user: VIEWER,
  card: { id: "card-a", name: "Carta A", rarity: "RARA", image: null,
    favourites: 1, animeId: "anime-a", animeTitle: "Anime A", anime: { slug: "anime-a" } },
};
const spin = { ...card, createdAt: card.obtainedAt, claimedAt: null, slot: 0 };
const meta = { page: 1, limit: 50, total: 1, totalPages: 1 };

test.beforeEach(async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
});

test("conservação distingue as cinco qualidades sem mudar a raridade", async ({ page }, testInfo) => {
  const conditions = [0.04, 0.1, 0.25, 0.45, 0.8];
  const labels = ["MINT", "NM", "EX", "PLAYED", "POOR"];
  await page.route("**/gacha/collection?**", route => route.fulfill({ json: {
    data: conditions.map((condition, i) => ({
      ...card, id: `quality-${i}`, condition,
      card: { ...card.card, name: `Conservação ${labels[i]}` },
    })),
    meta: { ...meta, total: 5 }, stats: { total: 5, totalValue: 500 },
  } }));
  await page.goto("/gacha/cartas");
  const surfaces = [];
  for (const label of labels) {
    const owned = page.getByRole("button", { name: new RegExp(`Conservação ${label}`) });
    await expect(owned).toBeVisible();
    await expect(owned.getByText("RARA", { exact: true })).toBeVisible();
    const surface = owned.locator('[aria-hidden].pointer-events-none:not(.condition-mint-glare)');
    await expect(surface).toHaveCount(1);
    surfaces.push(await surface.evaluate(el => {
      const css = getComputedStyle(el);
      return `${css.backgroundImage}|${css.boxShadow}`;
    }));
  }
  expect(new Set(surfaces).size).toBe(5);
  await page.screenshot({ path: testInfo.outputPath("conditions.png"), fullPage: true });
});

for (const unlock of ["clock", "alreadyUnlocked", "unlocked"]) {
  test(`claim libera por ${unlock}`, async ({ page }) => {
    const now = new Date("2026-09-11T00:00:00Z");
    await page.clock.install({ time: now });
    let unlocked = false;
    await page.route("**/gacha/status", route => route.fulfill({ json: {
      spinsLeft: 4, canSpin: true, nextSpinAt: null, pityDaysLeft: 30,
      canClaim: unlocked, nextClaimAt: unlocked ? null : new Date(+now + 12 * 3600_000).toISOString(),
      claimWarning: unlocked ? null : "Aguarde o fim do bloqueio.", bypassPriceCents: unlocked ? null : 299,
    } }));
    await page.route("**/gacha/spins", route => route.fulfill({ json: [spin] }));
    await page.route("**/gacha/bypass", route => {
      unlocked = true;
      return route.fulfill({ json: { [unlock]: true } });
    });
    await page.goto("/gacha");
    const claim = page.getByRole("button", { name: "Pegar carta" });
    await expect(claim).toBeDisabled();
    await expect(page.getByText("Previews desta hora (1/5)")).toBeVisible();
    if (unlock === "clock") {
      unlocked = true;
      await page.clock.fastForward(12 * 3600_000 + 3000);
    } else {
      await page.getByRole("button", { name: /Desbloquear agora/ }).click();
    }
    await expect(claim).toBeEnabled();
    expect(page.context().pages()).toHaveLength(1);
  });
}

test("preview e coleção não aninham controles interativos", async ({ page }) => {
  await page.route("**/gacha/recent?**", route => route.fulfill({ json: [card] }));
  await page.route("**/gacha/spins", route => route.fulfill({ json: [spin] }));
  await page.route("**/gacha/collection?**", route => route.fulfill({ json: {
    data: [card], meta, stats: { total: 1, totalValue: 100 },
  } }));
  await page.route("**/gacha/cards/owned-a", route => route.fulfill({ json: card }));
  await page.goto("/gacha");
  const preview = page.locator('a[href="/gacha?card=owned-a"]');
  await expect(preview).toBeVisible();
  await expect(preview.locator("a")).toHaveCount(0);
  await expect(page.locator("button a")).toHaveCount(0);
  await preview.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goto("/gacha/cartas");
  const owned = page.getByRole("button", { name: /Carta A/ });
  await expect(owned).toBeVisible();
  await expect(owned.locator("a")).toHaveCount(0);
  await owned.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("admin descarta cartas e respostas da seleção anterior", async ({ page }) => {
  await page.route("**/user/me", route => route.fulfill({ json: { ...VIEWER, role: "ADMIN" } }));
  await page.route("**/admin/users?**", route => route.fulfill({ json: {
    data: [{ id: "a", userName: "Usuario A" }, { id: "b", userName: "Usuario B" }], meta,
  } }));
  await page.route("**/gacha/admin/cards?**", route => route.fulfill({ json: { data: [], meta } }));
  let release!: () => void;
  let requested!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { requested = resolve; });
  await page.route("**/gacha/admin/users/a/cards?**", route => route.fulfill({ json: { data: [card], meta } }));
  await page.route("**/gacha/admin/users/b/cards?**", async route => {
    requested();
    await pending;
    await route.fulfill({ json: { data: [{ ...card, id: "owned-b", card: { ...card.card, name: "Carta B" } }], meta } });
  });
  await page.goto("/admin/gacha/jogadores");
  await page.getByLabel("Buscar usuário").fill("Usuario");
  await page.getByRole("button", { name: "Usuario A", exact: true }).click();
  await expect(page.getByText("Carta A", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Usuario B", exact: true }).click();
  await started;
  await expect(page.getByRole("button", { name: "Excluir", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Usuario A", exact: true }).click();
  await expect(page.getByText("Carta A", { exact: true })).toBeVisible();
  const response = page.waitForResponse(url => url.url().includes("/users/b/cards"));
  release();
  await response;
  await expect(page.getByText("Carta B", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Carta A", { exact: true })).toBeVisible();
});

test("admin reseta o ranking de todos com confirmação", async ({ page }) => {
  await page.route("**/user/me", route => route.fulfill({ json: { ...VIEWER, role: "ADMIN" } }));
  const confirmations: string[] = [];
  page.on("dialog", async dialog => {
    confirmations.push(dialog.message());
    await dialog.accept();
  });
  let resets = 0;
  await page.route("**/gacha/admin/gacha-ranking-reset", route => {
    resets += 1;
    return route.fulfill({ json: { cardsReset: 42, usersReset: 7, rankedSumBefore: 900 } });
  });
  await page.goto("/admin/gacha/jogadores");
  await page.getByRole("button", { name: "Resetar ranking" }).click();
  await expect(page.getByText(/Ranking resetado\. 42 cartas e 7 ajustes zerados/)).toBeVisible();
  expect(resets).toBe(1);
  expect(confirmations[0]).toContain("zera o ranking de todos os jogadores");
});

test("admin edita carta sem refazer a busca do anime", async ({ page }) => {
  await page.route("**/user/me", route => route.fulfill({ json: { ...VIEWER, role: "ADMIN" } }));
  const anime = { id: "anime-a", slug: "anime-a", title: "Anime A", coverImage: null, malId: 1 };
  const poolCard = {
    id: "card-a", name: "Personagem A", image: "https://img.test/a.jpg",
    imageHidden: false, rarity: "RARA", favourites: 1, animeId: anime.id,
    animeTitle: anime.title, status: "ACTIVE", source: "MAL", variantName: null,
    variantType: "STANDARD", createdAt: "2026-09-11T00:00:00Z",
    updatedAt: "2026-09-11T00:00:00Z", anime,
  };
  const patches: unknown[] = [];
  await page.route("**/gacha/admin/cards?**", route => route.fulfill({ json: { data: [poolCard], meta } }));
  await page.route("**/admin/animes?**", route => route.fulfill({ json: { data: [anime], meta } }));
  await page.route("**/gacha/admin/cards/card-a", route => {
    patches.push(route.request().postDataJSON());
    return route.fulfill({ json: poolCard });
  });

  await page.goto("/admin/gacha");
  await page.getByRole("button", { name: "Editar", exact: true }).click();

  // O anime da carta já vem selecionado: salvar não pode exigir nova busca.
  const select = page.getByLabel("Anime Selecionado");
  await expect(select).toHaveValue(anime.id);
  await expect(page.getByLabel("Buscar Anime no Catálogo", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: "Salvar Alterações", exact: true }).click();

  await expect.poll(() => patches.length).toBe(1);
  expect(patches[0]).toMatchObject({ name: "Personagem A", animeId: anime.id });
});

test("busca de anime ignora resposta antiga e mantém a seleção", async ({ page }) => {
  await page.route("**/user/me", route => route.fulfill({ json: { ...VIEWER, role: "ADMIN" } }));
  const animeA = { id: "anime-a", slug: "anime-a", title: "Anime A", coverImage: null };
  const animeB = { id: "anime-b", slug: "anime-b", title: "Anime B", coverImage: null };
  let release!: () => void;
  let requested!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { requested = resolve; });
  await page.route("**/gacha/admin/cards?**", route => route.fulfill({ json: { data: [], meta } }));
  await page.route("**/admin/animes?**", async route => {
    const search = new URL(route.request().url()).searchParams.get("search") ?? "";
    if (search === "Anime") {
      requested();
      await pending;
      return route.fulfill({ json: { data: [animeB], meta } });
    }
    return route.fulfill({ json: { data: [animeA, animeB], meta } });
  });

  await page.goto("/admin/gacha");
  await page.getByRole("button", { name: /Criar Carta/ }).click();
  const search = page.getByLabel("Buscar Anime no Catálogo", { exact: true });
  await search.fill("Anime A");
  await page.getByLabel("Anime Selecionado").selectOption(animeA.id);
  await search.fill("Anime");
  await started;
  await search.fill("Anime B");
  const settled = page.waitForResponse(r => new URL(r.url()).searchParams.get("search") === "Anime B");
  release();
  await settled;

  // A resposta antiga não pode trocar o anime escolhido.
  await expect(page.getByLabel("Anime Selecionado")).toHaveValue(animeA.id);
  await expect(page.getByRole("option", { name: /^Anime A/ })).toHaveCount(1);
  await expect(page.locator('span:text-is("Anime A")')).toBeVisible();
});

for (const staleFails of [false, true]) {
  test(`coleção ignora resposta antiga ${staleFails ? "com erro" : "com cartas"}`, async ({ page }) => {
    let release!: () => void;
    let requested!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { requested = resolve; });
    await page.route("**/gacha/collection?**", async route => {
      const rarity = new URL(route.request().url()).searchParams.get("rarity");
      if (rarity === "COMUM") {
        requested();
        await pending;
        if (staleFails) return route.fulfill({ status: 500, json: { message: "Erro antigo" } });
      }
      return route.fulfill({ json: {
        data: [{ ...card, card: { ...card.card, name: rarity || "Inicial" } }],
        meta: { ...meta, totalPages: rarity === "COMUM" ? 2 : 1 },
      } });
    });
  await page.goto("/gacha/cartas");
  await expect(page.getByRole("button", { name: /Inicial/ })).toBeVisible();
    await page.getByLabel("Raridade", { exact: true }).selectOption("COMUM");
    await started;
    await page.getByLabel("Raridade", { exact: true }).selectOption("RARA");
    await expect(page.getByRole("button", { name: /RARA/ }).first()).toBeVisible();
    const response = page.waitForResponse(r => new URL(r.url()).searchParams.get("rarity") === "COMUM");
    release();
    await (await response).finished();
    // Let the obsolete fetch continuation commit if it has not been invalidated.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: /COMUM/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Próxima", exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Raridade", { exact: true })).toHaveValue("RARA");
  });
}

test("destacar carta mostra erro e permite tentar novamente", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/gacha/collection?**", route => route.fulfill({ json: { data: [card], meta } }));
  let attempts = 0;
  await page.route("**/gacha/featured", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: null });
    return ++attempts === 1
      ? route.fulfill({ status: 500, json: { message: "Falha no destaque" } })
      : route.fulfill({ json: card });
  });
  await page.goto("/gacha/cartas");
  const feature = page.getByRole("button", { name: "Destacar no perfil" });
  await feature.click();
  await expect(page.locator('p[role="alert"]')).toContainText("Não foi possível destacar a carta.");
  await feature.click();
  await expect(page.getByRole("button", { name: "Em destaque" })).toBeDisabled();
  await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("virada da hora remove previews mesmo com giros restantes", async ({ page }) => {
  const now = new Date("2026-09-11T00:59:50Z");
  const expiresAt = "2026-09-11T01:00:00Z";
  await page.clock.install({ time: now });
  let expired = false;
  await page.route("**/gacha/status", route => route.fulfill({ json: {
    spinsLeft: expired ? 5 : 4, canSpin: true, nextSpinAt: null,
    canClaim: true, nextClaimAt: null, pityDaysLeft: 30,
  } }));
  await page.route("**/gacha/spins", route => route.fulfill({ json: expired ? [] : [{ ...spin, expiresAt }] }));
  await page.goto("/gacha");
  const claim = page.getByRole("button", { name: "Pegar carta" });
  await expect(claim).toBeEnabled();
  expired = true;
  await page.clock.fastForward(10_000);
  await expect(claim).toBeDisabled();
  await page.clock.fastForward(3000);
  await expect(page.getByRole("button", { name: "Girar (5)", exact: true })).toBeEnabled();
  await expect(page.getByText("Previews desta hora (1/5)")).toHaveCount(0);
});

test("checkout Pix oferece link mesmo quando popups são bloqueados", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.clock.install();
  let paid = false;
  await page.route("**/gacha/status", route => route.fulfill({ json: {
    spinsLeft: 4, canSpin: true, nextSpinAt: null,
    canClaim: paid, nextClaimAt: null,
    claimWarning: paid ? null : "Aguarde o fim do bloqueio.",
    bypassPriceCents: paid ? null : 299,
  } }));
  await page.route("**/gacha/spins", route => route.fulfill({ json: [spin] }));
  await page.route("**/gacha/bypass", route => route.fulfill({ json: {
    reference: "checkout-test", checkoutUrl: "https://livepix.gg/checkout-test", amountCents: 299,
  } }));
  await page.route("**/gacha/bypass/checkout-test", route => route.fulfill({ json: { status: paid ? "PAID" : "PENDING" } }));
  await page.goto("/gacha");
  await page.getByRole("button", { name: /Desbloquear agora/ }).click();
  const checkout = page.getByRole("link", { name: "Abrir checkout Pix" });
  await expect(checkout).toHaveAttribute("href", "https://livepix.gg/checkout-test");
  await expect(checkout).toHaveAttribute("target", "_blank");
  paid = true;
  await page.clock.fastForward(3000);
  await expect(page.getByRole("button", { name: "Pegar carta" })).toBeEnabled();
  await expect(checkout).toHaveCount(0);
});

test("pix: falhas transitórias não matam o polling nem o link ruem", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.clock.install();
  let paid = false;
  let polls = 0;
  await page.route("**/gacha/status", route => route.fulfill({ json: {
    spinsLeft: 4, canSpin: true, nextSpinAt: null,
    canClaim: paid, nextClaimAt: null,
    claimWarning: paid ? null : "Aguarde o fim do bloqueio.",
    bypassPriceCents: paid ? null : 299,
  } }));
  await page.route("**/gacha/spins", route => route.fulfill({ json: [spin] }));
  await page.route("**/gacha/bypass", route => route.fulfill({ json: {
    reference: "checkout-ttl", checkoutUrl: "https://livepix.gg/checkout-ttl", amountCents: 299,
  } }));
  await page.route("**/gacha/bypass/checkout-ttl", route => {
    polls += 1;
    if (polls <= 2) return route.fulfill({ status: 500, json: { message: "transiente" } });
    return route.fulfill({ json: { status: paid ? "PAID" : "PENDING" } });
  });
  await page.goto("/gacha");
  await page.getByRole("button", { name: /Desbloquear agora/ }).click();
  const checkout = page.getByRole("link", { name: "Abrir checkout Pix" });
  await expect(checkout).toBeVisible();
  await page.clock.fastForward(4 * 60_000);
  await expect(checkout).toBeVisible();
  await expect(page.getByRole("button", { name: "Pegar carta" })).toBeDisabled();
  paid = true;
  await checkout.click();
  await expect(page.getByRole("button", { name: "Pegar carta" })).toBeEnabled();
  await expect(checkout).toHaveCount(0);
});

test("link do Pix reconsulta status ao clicar (auto-cura após rede suspensa)", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.clock.install();
  let paid = false;
  await page.route("**/gacha/status", route => route.fulfill({ json: {
    spinsLeft: 4, canSpin: true, nextSpinAt: null,
    canClaim: paid, nextClaimAt: null,
    claimWarning: paid ? null : "Aguarde o fim do bloqueio.",
    bypassPriceCents: paid ? null : 299,
  } }));
  await page.route("**/gacha/spins", route => route.fulfill({ json: [spin] }));
  await page.route("**/gacha/bypass", route => route.fulfill({ json: {
    reference: "checkout-reclick", checkoutUrl: "https://livepix.gg/checkout-reclick", amountCents: 299,
  } }));
  await page.route("**/gacha/bypass/checkout-reclick", route => route.fulfill({ json: { status: paid ? "PAID" : "PENDING" } }));
  await page.goto("/gacha");
  await page.getByRole("button", { name: /Desbloquear agora/ }).click();
  const checkout = page.getByRole("link", { name: "Abrir checkout Pix" });
  await expect(checkout).toBeVisible();
  paid = true;
  await checkout.click();
  await expect(page.getByRole("button", { name: "Pegar carta" })).toBeEnabled();
  await expect(checkout).toHaveCount(0);
});

test("navegação entre perfis zera abas (cartas não vazam do perfil anterior)", async ({ page }) => {
  const profile = (id: string, name: string, userName: string) => ({
    id, name, userName, avatar: null, bio: null, role: "USER", myAnimeList: null,
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    _count: { comments: 0, ratings: 0, favorites: 0, watchHistories: 0, followers: 0, following: 0 },
  });
  const ana = profile("u-ana", "Ana", "ana");
  const bruno = profile("u-bruno", "Bruno", "bruno");
  const anaCard = { ...card, id: "ana-1", user: { ...VIEWER, id: "u-ana", userName: "ana" }, card: { ...card.card, id: "card-ana", name: "Carta A" } };
  const brunoCard = { ...card, id: "bruno-1", user: { ...VIEWER, id: "u-bruno", userName: "bruno" }, card: { ...card.card, id: "card-bruno", name: "Carta B" } };
  const result = (data: unknown) => ({ data, meta });

  const usersApi = (p: string) => new RegExp(`//localhost:3001/(?:api/)?${p}$`);

  await page.route(usersApi("users/ana"), route => route.fulfill({ json: ana }));
  await page.route(usersApi("users/bruno"), route => route.fulfill({ json: bruno }));
  await page.route(/\/\/localhost:3001\/(?:api\/)?social\/following\/u-ana/, route => route.fulfill({ json: result([bruno]) }));
  await page.route(usersApi("gacha/collection\\?.*"), route => {
    const id = new URL(route.request().url()).searchParams.get("userId");
    return route.fulfill({ json: { data: id === "u-ana" ? [anaCard] : id === "u-bruno" ? [brunoCard] : [], meta } });
  });

  await page.goto("/usuarios/ana");
  await expect(page.getByRole("heading", { name: "Ana" })).toBeVisible();
  await page.getByRole("button", { name: "Cartas" }).click();
  await expect(page.getByText("Carta A")).toBeVisible();
  await page.getByRole("button", { name: "Seguindo", exact: true }).click();
  await expect(page.getByRole("link", { name: /Bruno/ })).toBeVisible();
  await page.getByRole("link", { name: /Bruno/ }).click();
  await expect(page.getByRole("heading", { name: "Bruno" })).toBeVisible();
  await page.getByRole("button", { name: "Cartas" }).click();
  await expect(page.getByText("Carta B")).toBeVisible();
  await expect(page.getByText("Carta A")).toHaveCount(0);
});

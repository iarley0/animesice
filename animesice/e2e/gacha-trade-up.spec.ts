import { expect, test, type Page, type Route } from "./fixtures";
import { blockAds, loginAs, mockGeneric, VIEWER } from "./helpers";

const CARD_ART_URL = "https://cdn.example.test/trade-up-art.svg";
const CARD_ART_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 360 480">
  <defs>
    <linearGradient id="bg" x2="0" y2="1">
      <stop stop-color="#173d52" />
      <stop offset="1" stop-color="#09121d" />
    </linearGradient>
    <radialGradient id="glow">
      <stop stop-color="#38e8da" stop-opacity=".85" />
      <stop offset="1" stop-color="#38e8da" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="360" height="480" fill="url(#bg)" />
  <circle cx="180" cy="205" r="155" fill="url(#glow)" />
  <path d="M80 370 180 120l100 250-100-55z" fill="#b5fff6" fill-opacity=".72" />
  <text x="180" y="445" fill="#f3ffff" font-family="sans-serif" font-size="24" text-anchor="middle">TEST ART</text>
</svg>`;

const transitions = [
  { source: "COMUM", target: "INCOMUM", label: "INCOMUM" },
  { source: "INCOMUM", target: "RARA", label: "RARA" },
  { source: "RARA", target: "EPICA", label: "ÉPICA" },
  { source: "EPICA", target: "LENDARIA", label: "LENDÁRIA" },
  { source: "LENDARIA", target: "MITICA", label: "MÍTICA" },
  { source: "MITICA", target: "GALACTICA", label: "GALÁCTICA" },
] as const;

function card(
  id: string,
  rarity: string,
  name: string,
  image: string | null = null,
) {
  return {
    id,
    condition: 0.02,
    conditionLabel: "MINT",
    foil: "NORMAL",
    edition: 1,
    value: 100,
    obtainedAt: "2026-11-30T00:00:00.000Z",
    user: VIEWER,
    card: {
      id: `catalog-${id}`,
      name,
      rarity,
      image,
      imageHidden: false,
      favourites: 0,
      animeId: null,
      animeTitle: null,
      anime: null,
    },
  };
}

function cardsFor(
  rarity: string,
  cardBack?: string,
  image: string | null = null,
) {
  return Array.from({ length: 4 }, (_, index) => ({
    ...card(
      `owned-${index + 1}`,
      rarity,
      `Carta ${rarity} ${index + 1}`,
      image,
    ),
    user: cardBack ? { ...VIEWER, gachaCardBack: cardBack } : VIEWER,
  }));
}

function resultFor(
  rarity: string,
  id = "received-card",
  image: string | null = null,
) {
  const result = card(id, rarity, `Carta obtida ${rarity}`, image);
  return {
    type: "CARD",
    consumedIds: ["owned-1", "owned-2", "owned-3", "owned-4"],
    result: {
      id: result.id,
      cardId: result.card.id,
      condition: result.condition,
      conditionLabel: result.conditionLabel,
      foil: result.foil,
      edition: 99,
      value: 250,
      card: {
        ...result.card,
        editionCounter: 99,
      },
    },
  };
}

async function setupTradeUp(
  page: Page,
  initialRarity: string,
  cardBack?: string,
  image: string | null = null,
) {
  await blockAds(page);
  await mockGeneric(page);
  await loginAs(page);
  await page.route(CARD_ART_URL, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
      body: CARD_ART_SVG,
    }),
  );

  let inventory = cardsFor(initialRarity, cardBack, image);
  await page.route("**/gacha/collection?**", (route) =>
    route.fulfill({
      json: {
        data: inventory,
        meta: { page: 1, limit: 24, total: inventory.length, totalPages: 1 },
        stats: { total: inventory.length, totalValue: 400, medals: [] },
      },
    }),
  );
  await page.route("**/gacha/wishlist?**", (route) =>
    route.fulfill({ json: { private: false, isPublic: false, cards: [], sets: [] } }),
  );
  await page.route("**/gacha/economy/skins/mine", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/gacha/trade-up");
  return {
    setInventory(next: ReturnType<typeof card>[]) {
      inventory = next;
    },
  };
}

async function confirmCards(page: Page) {
  for (let index = 1; index <= 4; index += 1) {
    await page
      .getByRole("button", { name: `Adicionar Carta COMUM ${index} ao Trade-up` })
      .click();
  }
  await page.getByRole("button", { name: "Forjar Carta (4/4)" }).click();
  const confirmation = page.getByRole("dialog", {
    name: "Confirmar Trade-up permanente?",
  });
  await confirmation
    .getByRole("button", { name: "Consumir Itens e Realizar Trade-up" })
    .click();
  return page.getByRole("dialog", { name: "Resultado do Trade-up de cartas" });
}

for (const transition of transitions) {
  test(`trade-up ${transition.source} → ${transition.target} revela a raridade correta`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setupTradeUp(page, transition.source);

    await page.route("**/gacha/economy/trade-up/cards", async (route) => {
      const request = route.request().postDataJSON() as { copyIds: string[] };
      expect(request.copyIds).toHaveLength(4);
      expect(new Set(request.copyIds).size).toBe(4);
      await route.fulfill({ json: resultFor(transition.target) });
    });

    for (let index = 1; index <= 4; index += 1) {
      await page
        .getByRole("button", {
          name: new RegExp(`Adicionar Carta ${transition.source} ${index} ao Trade-up`),
        })
        .click();
    }
    await page.getByRole("button", { name: "Forjar Carta (4/4)" }).click();
    await page
      .getByRole("dialog", { name: "Confirmar Trade-up permanente?" })
      .getByRole("button", { name: "Consumir Itens e Realizar Trade-up" })
      .click();

    const reveal = page.getByRole("dialog", {
      name: "Resultado do Trade-up de cartas",
    });
    await expect(
      reveal.getByRole("heading", { name: transition.label, exact: true }),
    ).toBeVisible();
    await expect(reveal.getByRole("heading", { name: `Carta obtida ${transition.target}` }))
      .toBeVisible();
  });
}

test("a arte da carta é incluída na textura e no resultado", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setupTradeUp(page, "COMUM", undefined, CARD_ART_URL);
  await page.route("**/gacha/economy/trade-up/cards", (route) =>
    route.fulfill({
      json: resultFor("INCOMUM", "received-with-art", CARD_ART_URL),
    }),
  );

  const reveal = await confirmCards(page);
  await expect(
    reveal.getByRole("heading", { name: "INCOMUM", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(
    reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
  ).toBeVisible({ timeout: 15000 });
});

test("pular durante uma API lenta espera a resposta antes de revelar", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await setupTradeUp(page, "COMUM");

  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  await page.route("**/gacha/economy/trade-up/cards", async (route) => {
    await responseGate;
    await route.fulfill({ json: resultFor("INCOMUM") });
  });

  try {
    const reveal = await confirmCards(page);
    await expect(reveal.getByRole("button", { name: "Pular animação" }))
      .toBeVisible();
    await reveal.getByRole("button", { name: "Pular animação" }).click();
    await expect(reveal.getByText(/Aguardando a resposta segura do servidor/))
      .toBeVisible();
    await expect(
      reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
    ).toHaveCount(0);
    releaseResponse();
    await expect(
      reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
    ).toBeVisible();
  } finally {
    releaseResponse();
  }
});

test("pular durante o carregamento do módulo Three é aplicado ao iniciar", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await setupTradeUp(page, "COMUM", "SLOW_BACK");

  let releaseBack!: () => void;
  const backGate = new Promise<void>((resolve) => {
    releaseBack = resolve;
  });
  let markBackRequested!: () => void;
  const backRequested = new Promise<void>((resolve) => {
    markBackRequested = resolve;
  });
  await page.route("**/gacha/card-backs/SLOW_BACK", async (route) => {
    markBackRequested();
    await backGate;
    await route.fulfill({ json: { svg: null, previewUrl: null } });
  });
  await page.route("**/gacha/economy/trade-up/cards", (route) =>
    route.fulfill({ json: resultFor("INCOMUM") }),
  );

  let releaseChunk!: () => void;
  const chunkGate = new Promise<void>((resolve) => {
    releaseChunk = resolve;
  });
  let markChunkRequested!: () => void;
  const chunkRequested = new Promise<void>((resolve) => {
    markChunkRequested = resolve;
  });
  try {
    for (let index = 1; index <= 4; index += 1) {
      await page
        .getByRole("button", {
          name: `Adicionar Carta COMUM ${index} ao Trade-up`,
        })
        .click();
    }
    await page.getByRole("button", { name: "Forjar Carta (4/4)" }).click();
    await page
      .getByRole("dialog", { name: "Confirmar Trade-up permanente?" })
      .getByRole("button", { name: "Consumir Itens e Realizar Trade-up" })
      .click();
    const reveal = page.getByRole("dialog", {
      name: "Resultado do Trade-up de cartas",
    });
    await backRequested;
    await expect(reveal.getByRole("button", { name: "Pular animação" }))
      .toBeVisible();
    await reveal.getByRole("button", { name: "Pular animação" }).click();
    await page.route("**/_next/static/chunks/**", async (route) => {
      if (route.request().resourceType() === "script") {
        markChunkRequested();
        await chunkGate;
      }
      await route.continue();
    });
    releaseBack();
    await chunkRequested;
    releaseChunk();
    await expect(
      reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
    ).toBeVisible();
  } finally {
    releaseBack();
    releaseChunk();
  }
});

test("erro da API usa a mensagem existente e mantém a seleção", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setupTradeUp(page, "COMUM");
  await page.route("**/gacha/economy/trade-up/cards", (route) =>
    route.fulfill({
      status: 409,
      json: { message: "Uma carta não está mais disponível." },
    }),
  );

  const reveal = await confirmCards(page);
  await expect(reveal.getByRole("alert")).toContainText(
    "não estão mais disponíveis",
  );
  await reveal.getByRole("button", { name: "Voltar à seleção" }).click();
  await expect(
    page.getByRole("button", { name: "Remover Carta COMUM 1 ao Trade-up" }),
  ).toBeVisible();
});

test("sem WebGL a resposta aparece no componente de carta do site", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => null,
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setupTradeUp(page, "COMUM");
  await page.route("**/gacha/economy/trade-up/cards", (route) =>
    route.fulfill({ json: resultFor("INCOMUM") }),
  );

  const reveal = await confirmCards(page);
  await expect(
    reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
  ).toBeVisible();
  await expect(reveal.getByText(/animação não ficou disponível/)).toBeVisible();
});

test("fechar durante a espera não impede a atualização do inventário", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const state = await setupTradeUp(page, "COMUM");

  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  await page.route("**/gacha/economy/trade-up/cards", async (route) => {
    state.setInventory([card("received", "INCOMUM", "Carta recebida no servidor")]);
    await responseGate;
    await route.fulfill({ json: resultFor("INCOMUM", "received") });
  });

  try {
    const reveal = await confirmCards(page);
    await reveal.getByRole("button", { name: "Fechar animação do Trade-up" }).click();
    releaseResponse();
    await expect(page.getByText("Carta recebida no servidor", { exact: true }))
      .toBeVisible();
  } finally {
    releaseResponse();
  }
});

test("a mesma página permite repetir o fluxo sem reutilizar a animação anterior", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setupTradeUp(page, "COMUM");
  let calls = 0;
  await page.route("**/gacha/economy/trade-up/cards", async (route) => {
    calls += 1;
    await route.fulfill({ json: resultFor("INCOMUM", `received-${calls}`) });
  });

  for (let repeat = 1; repeat <= 3; repeat += 1) {
    const reveal = await confirmCards(page);
    await expect(
      reveal.getByRole("heading", { name: `Carta obtida INCOMUM` }),
    ).toBeVisible();
    await reveal.getByRole("button", { name: "Fazer outro Trade-up" }).click();
  }
  expect(calls).toBe(3);
});

test("animação WebGL completa progride até a revelação sem fallback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await setupTradeUp(page, "COMUM", undefined, CARD_ART_URL);
  await page.route("**/gacha/economy/trade-up/cards", (route) =>
    route.fulfill({
      json: resultFor("INCOMUM", "received-webgl", CARD_ART_URL),
    }),
  );

  const reveal = await confirmCards(page);
  const canvas = reveal.locator("canvas");
  await expect(canvas).toBeVisible();

  await expect(
    reveal.getByRole("heading", { name: "INCOMUM", exact: true }),
  ).toBeVisible({ timeout: 25000 });
  await expect(
    reveal.getByRole("heading", { name: "Carta obtida INCOMUM" }),
  ).toBeVisible();
  await expect(
    reveal.getByRole("button", { name: "Fazer outro Trade-up" }),
  ).toBeVisible();
  await expect(
    reveal.getByRole("button", { name: "Continuar" }),
  ).toBeVisible();
  await expect(reveal.getByText(/animação não ficou disponível/)).toHaveCount(0);
});

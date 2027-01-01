import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

const WEEKDAY_IDX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getTodayInTimeZone(timeZone: string): number {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(new Date());
  return WEEKDAY_IDX[short] ?? new Date().getDay();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.cookie = "animesice_adfree=1; path=/; SameSite=Lax";
  });
  await page.route("https://al5sm.com/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.route("**/api/donations/modal", (route) =>
    route.fulfill({ json: { config: { modalEnabled: false } } }),
  );
  await page.route("**/api/vip/adblock-config", (route) =>
    route.fulfill({ json: { mode: "off" } }),
  );
  await page.route("**/api/genre", (route) =>
    route.fulfill({ json: [{ slug: "acao", name: "Ação" }] }),
  );
});

test("/aleatorio envia filtros de mood, tag e episódios e remove params privados sem login", async ({
  page,
}) => {
  const seenUrls: string[] = [];
  await page.route("**/api/user/me", (route) =>
    route.fulfill({ status: 401, json: { message: "Unauthorized" } }),
  );
  await page.route("**/api/anime/random**", (route) => {
    seenUrls.push(route.request().url());
    return route.fulfill({
      json: {
        id: "a1",
        slug: "frieren",
        title: "Frieren",
        status: "AIRING",
        format: "TV",
        audio: "LEGENDADO",
        rating: 9.2,
        synopsis: "Uma jornada calma.",
        genres: [{ slug: "acao", name: "Ação" }],
        episodes: [{ number: 1 }],
      },
    });
  });

  await page.goto("/aleatorio");
  await expect(page.getByRole("heading", { name: "Frieren" })).toBeVisible();

  await page.getByLabel("Mood / clima").fill("calmo");
  await page.getByLabel("Tag").fill("fantasia");
  await page.getByLabel("Ep. mín.").fill("12");
  await page.getByLabel("Ep. máx.").fill("28");
  await page.getByRole("button", { name: "Sortear" }).click();

  await expect.poll(() => seenUrls.some((u) => u.includes("mood=calmo"))).toBe(true);
  const last = new URL(seenUrls[seenUrls.length - 1]);
  expect(last.searchParams.get("mood")).toBe("calmo");
  expect(last.searchParams.get("tag")).toBe("fantasia");
  expect(last.searchParams.get("minEpisodes")).toBe("12");
  expect(last.searchParams.get("maxEpisodes")).toBe("28");
  expect(last.searchParams.has("listMode")).toBe(false);
  expect(last.searchParams.has("excludeWatched")).toBe(false);
  expect(last.searchParams.has("excludeInLists")).toBe(false);
});

test("/calendario exibe fuso, Hoje, e abre formulário pré-preenchido ao agendar sala", async ({
  page,
}) => {
  const payloads: Array<Record<string, unknown>> = [];
  const todayDay = getTodayInTimeZone("America/Sao_Paulo");
  await loginAs(page);
  await page.route("**/api/calendar/me**", (route) =>
    route.fulfill({
      json: {
        timezone: "America/Sao_Paulo",
        sourceTz: "America/Sao_Paulo",
        total: 1,
        days: {
          0: [],
          1: [],
          2: [],
          3: [],
          4: [],
          5: [],
          6: [],
          [todayDay]: [
            {
              animeId: "a1",
              slug: "frieren",
              title: "Frieren",
              coverImage: null,
              status: "AIRING",
              dayOfWeek: todayDay,
              time: "14:00",
              sourceDayOfWeek: todayDay,
              sourceTime: "14:00",
              sources: ["favorites"],
            },
          ],
        },
      },
    }),
  );
  await page.route("**/api/room", async (route) => {
    if (route.request().method() === "POST") {
      payloads.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({
        status: 201,
        json: { slug: "sala-frieren-1", animeSlug: "frieren", episodeNumber: 3 },
      });
    }
    return route.continue();
  });

  await page.goto("/calendario");
  const personalAgenda = page.getByRole("region", {
    name: "Minha agenda semanal",
  });
  await expect(personalAgenda.getByText("America/Sao_Paulo")).toBeVisible();
  await expect(personalAgenda.getByText("Hoje", { exact: true })).toBeVisible();
  await expect(personalAgenda.getByText("Frieren")).toBeVisible();

  await page.getByRole("button", { name: "Agendar sala para Frieren" }).click();
  expect(payloads).toHaveLength(0);

  await page.getByLabel("Episódio para Frieren").fill("3");
  await page.getByLabel("Data e hora para Frieren").fill("2026-12-25T18:30");
  await page.getByRole("button", { name: "Criar sala" }).click();

  await expect.poll(() => payloads.length).toBe(1);
  const createPayload = payloads[0];
  expect(createPayload.animeSlug).toBe("frieren");
  expect(createPayload.episodeNumber).toBe(3);
  expect(typeof createPayload.scheduledAt).toBe("string");
  await expect(page.getByRole("link", { name: "Abrir sala" })).toHaveAttribute(
    "href",
    "/sala/sala-frieren-1",
  );
});

test("/calendario trata estado vazio e erro da agenda personalizada", async ({
  page,
}) => {
  await loginAs(page);
  await page.route("**/api/calendar/me**", (route) =>
    route.fulfill({
      json: {
        timezone: "UTC",
        sourceTz: "America/Sao_Paulo",
        total: 0,
        days: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
      },
    }),
  );

  await page.goto("/calendario");
  await expect(
    page.getByText(/Nenhum anime dos seus favoritos ou listas/),
  ).toBeVisible();

  await page.route("**/api/calendar/me**", (route) =>
    route.fulfill({ status: 500, json: { message: "Falha ao carregar agenda." } }),
  );
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Falha ao carregar agenda.");
});

test("/importar exibe rawTitle e externalId nas entradas inválidas", async ({
  page,
}) => {
  await loginAs(page);
  await page.route("**/api/import", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    expect(body.source).toBe("anilist");
    expect(body.destination).toBe("favorites");
    expect(body.username).toBe("iarley");
    return route.fulfill({
      json: {
        source: "anilist",
        destination: "favorites",
        total: 2,
        imported: 1,
        alreadyExisting: 0,
        notFound: 0,
        invalid: 1,
        items: {
          imported: [
            { animeId: "a1", slug: "frieren", title: "Frieren", externalId: "154587" },
          ],
          alreadyExisting: [],
          notFound: [],
          invalid: [
            {
              rawTitle: "Título Quebrado",
              externalId: "999123",
              reason: "Formato inválido",
            },
          ],
        },
      },
    });
  });

  await page.goto("/importar");
  await page.getByRole("button", { name: "AniList" }).click();
  await page.getByRole("button", { name: "Usuário público" }).click();
  await page.getByPlaceholder("ex.: iarley").fill("iarley");
  await page.getByRole("button", { name: "Iniciar importação" }).click();

  await expect(page.getByText("Título Quebrado")).toBeVisible();
  await expect(page.getByText("ID 999123")).toBeVisible();
  await expect(page.getByText("Formato inválido")).toBeVisible();
});

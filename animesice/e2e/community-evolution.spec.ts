import { expect, test } from "./fixtures";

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

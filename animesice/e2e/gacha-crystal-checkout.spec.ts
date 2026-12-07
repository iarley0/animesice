import { expect, test } from "./fixtures";
import { blockAds, loginAs } from "./helpers";

test("reuses an uncertain Pix attempt, then replaces a confirmed expired attempt", async ({ page }) => {
  await blockAds(page);
  await loginAs(page);
  await page.route("**/gacha/crystals?**", (route) =>
    route.fulfill({
      json: {
        balance: 0,
        reserved: 0,
        available: 0,
        events: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      },
    }),
  );
  const keys: string[] = [];
  await page.route("**/billing/crystals/checkout", (route) => {
    const { idempotencyKey } = route.request().postDataJSON() as {
      idempotencyKey: string;
    };
    keys.push(idempotencyKey);
    if (keys.length === 1) {
      return route.fulfill({ status: 503, json: { message: "Pix indisponível." } });
    }
    if (idempotencyKey === keys[0]) {
      return route.fulfill({ json: { id: "old", status: "EXPIRED", checkoutUrl: null } });
    }
    return route.fulfill({
      json: { id: "new", status: "PENDING", checkoutUrl: "https://checkout.example/pix" },
    });
  });

  await page.goto("/gacha/crystals");
  const buy = page.getByRole("button", { name: "Comprar via Pix" }).first();
  await buy.click();
  await expect(page.getByText("Pix indisponível.", { exact: true })).toBeVisible();
  await buy.click();
  await expect(page.getByRole("link", { name: "Abrir checkout Pix" })).toHaveAttribute(
    "href",
    "https://checkout.example/pix",
  );
  expect(keys).toHaveLength(3);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

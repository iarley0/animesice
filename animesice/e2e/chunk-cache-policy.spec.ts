import { expect, test } from "./fixtures";

test("missing RustJX chunks are never cached as immutable", async ({ request }) => {
  const response = await request.get(
    `/chunks/missing-${Date.now()}.js`,
  );

  expect(response.status()).toBe(404);
  const cacheControl = response.headers()["cache-control"] ?? "";
  expect(cacheControl).not.toContain("immutable");
  expect(cacheControl).not.toContain("max-age=31536000");
});

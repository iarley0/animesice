import { expect, test as base } from "@playwright/test";

export { expect };
export type { Page, Route } from "@playwright/test";
export const test = base.extend({
  page: async ({ page }, use) => {
    // Page specs exercise the app; intro.spec.ts owns the first-visit flow.
    await page.addInitScript(() => {
      try {
        sessionStorage.setItem("animesice:splash-seen", "1");
      } catch {}
    });
    const providePage = use;
    await providePage(page);
  },
});

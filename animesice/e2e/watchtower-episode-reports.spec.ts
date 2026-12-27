import { expect, test } from "./fixtures";
import { loginAs } from "./helpers";

test("Watchtower displays Episode Reports with filters, pagination, resolve/dismiss, and survives status failure", async ({
  page,
}) => {
  await loginAs(page, { role: "SUPERADMIN" });

  let statusShouldFail = true;
  await page.route("**/admin/watchtower/status**", async (route) => {
    if (statusShouldFail) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "Status unavailable" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        paused: false,
        jobs: { PENDING: 0, RUNNING: 0, DONE: 1, FAILED: 0, DEAD: 0 },
        sources: [],
        retryableJobs: [],
      }),
    });
  });

  const resolvedIds = new Set<string>();
  const dismissedIds = new Set<string>();
  const requests: string[] = [];

  await page.route("**/admin/reports**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    requests.push(url.pathname + url.search);

    if (req.method() === "PATCH" && url.pathname.endsWith("/resolve")) {
      const id = url.pathname.split("/").at(-2) ?? "";
      resolvedIds.add(id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ id, status: "RESOLVED" }),
      });
      return;
    }
    if (req.method() === "PATCH" && url.pathname.endsWith("/dismiss")) {
      const id = url.pathname.split("/").at(-2) ?? "";
      dismissedIds.add(id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ id, status: "DISMISSED" }),
      });
      return;
    }

    const pageNum = Number(url.searchParams.get("page") ?? "1");
    const items = [
      {
        id: `rep-${pageNum}-1`,
        reporterId: "u1",
        reporter: { id: "u1", name: "User 1", userName: "user1" },
        moderatorId: null,
        moderator: null,
        targetType: "EPISODE",
        targetId: `ep-${pageNum}-1`,
        reason: "VIDEO_NOT_LOADING",
        notes: null,
        status: resolvedIds.has(`rep-${pageNum}-1`)
          ? "RESOLVED"
          : dismissedIds.has(`rep-${pageNum}-1`)
            ? "DISMISSED"
            : "PENDING",
        moderationNote: null,
        episode: {
          id: `ep-${pageNum}-1`,
          number: pageNum * 5,
          anime: { title: `Frieren P${pageNum}`, slug: `frieren-p${pageNum}` },
        },
        resolvedAt: null,
        createdAt: "2026-12-26T22:00:00.000Z",
        updatedAt: "2026-12-26T22:00:00.000Z",
      },
    ];

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: items,
        meta: { total: 40, page: pageNum, limit: 20, totalPages: 2 },
      }),
    });
  });

  await page.goto("/admin/watchtower");

  const section = page.getByTestId("watchtower-episode-reports");
  await expect(section).toBeVisible();
  await expect(section).toContainText("Frieren P1");
  await expect(section).toContainText("(frieren-p1)");
  await expect(section).toContainText("EP 5");
  await expect(section).toContainText("Vídeo não carrega");
  await expect(section).toContainText("Pendente");

  // Reason filter
  await section.getByRole("button", { name: "Vídeo não carrega" }).click();
  await expect
    .poll(() => requests.some((r) => r.includes("reason=VIDEO_NOT_LOADING")))
    .toBe(true);

  await section.getByRole("button", { name: "Áudio/Legenda errada" }).click();
  await expect
    .poll(() => requests.some((r) => r.includes("reason=WRONG_AUDIO_SUBTITLE")))
    .toBe(true);

  await section.getByRole("button", { name: "Episódio incorreto" }).click();
  await expect
    .poll(() => requests.some((r) => r.includes("reason=WRONG_EPISODE")))
    .toBe(true);

  await section.getByRole("button", { name: "Todos" }).click();

  // Resolve action
  await section.getByRole("button", { name: "Resolver" }).click();
  await expect(section).toContainText("Resolvido");

  // Pagination
  await section.getByRole("button", { name: "Próxima" }).click();
  await expect(section).toContainText("Frieren P2");
  await expect(section).toContainText("2 / 2");

  // Dismiss action on page 2
  await section.getByRole("button", { name: "Rejeitar" }).click();
  await expect(section).toContainText("Rejeitado");

  statusShouldFail = false;
});

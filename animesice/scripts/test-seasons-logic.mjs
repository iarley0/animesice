import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

const apiSource = readFileSync(resolve(root, "src/lib/seasons-api.ts"), "utf8");
const badgesSource = readFileSync(
  resolve(root, "src/features/seasons/ProfileSeasonBadges.tsx"),
  "utf8",
);
const bannerSource = readFileSync(
  resolve(root, "src/features/seasons/SeasonHighlightBanner.tsx"),
  "utf8",
);
const rulesSource = readFileSync(
  resolve(root, "src/features/seasons/HowToEarnXpView.tsx"),
  "utf8",
);
const mePageSource = readFileSync(
  resolve(root, "app/(app)/me/page.tsx"),
  "utf8",
);

// 1. LegacyBadge & LegacySeasonSnapshot match Prisma contract (PR #20)
for (const field of [
  "badgeCode: string",
  "badgeName: string",
  "xpEarned: number",
  "cosmeticStyle: string | null",
  "cosmeticFrame: string | null",
  "rankPosition: number | null",
  "awardedAt: string",
]) {
  assert.ok(apiSource.includes(field), `LegacyBadge missing field: ${field}`);
}
const legacyBadgeBlock = apiSource.match(/interface LegacyBadge \{[\s\S]*?\n\}/)?.[0] ?? "";
assert.ok(
  legacyBadgeBlock && !legacyBadgeBlock.includes("label: string;"),
  "LegacyBadge must not include non-existent label field",
);
assert.ok(
  !/interface LegacySeasonSnapshot\s*\{\s*id:\s*string/.test(apiSource),
  "LegacySeasonSnapshot must not include non-existent id field",
);
assert.ok(
  apiSource.includes("updatedAt: string;"),
  "LegacySeasonSnapshot must include updatedAt",
);

// 2. ProfileSeasonBadges clears state on identity switch and uses backend fields
assert.ok(
  badgesSource.includes("setActive(null);") &&
    badgesSource.includes("setLegacy(null);"),
  "ProfileSeasonBadges must reset active/legacy state when userId/isOwnProfile changes",
);
assert.ok(
  badgesSource.includes("badge.badgeName") &&
    badgesSource.includes("badge.xpEarned") &&
    badgesSource.includes("getSeasonLevelFromXp(badge.xpEarned)"),
  "ProfileSeasonBadges must render badgeName/xpEarned and derive level safely",
);
assert.ok(
  !badgesSource.includes("badge.label") &&
    !badgesSource.includes("badge.level") &&
    !badgesSource.includes("badge.xp "),
  "ProfileSeasonBadges must not reference undefined legacy badge fields",
);
assert.ok(
  badgesSource.includes("fetchMyLegacy()") &&
    badgesSource.includes("fetchUserLegacy(userId)"),
  "ProfileSeasonBadges must use /seasons/me/legacy for own profile and /users/:id/legacy otherwise",
);

// 3. Home banner uses a high-contrast dark surface container over light s.discover
assert.ok(
  bannerSource.includes("bg-ink") &&
    bannerSource.includes("max-w-4xl") &&
    bannerSource.includes("px-4 sm:px-6"),
  "SeasonHighlightBanner must render in a contained dark surface with outer mobile gutters on s.discover",
);

// 4. HowToEarnXpView covers loading, error, active season states, and localized labels
assert.ok(
  rulesSource.includes('role="alert"') &&
    rulesSource.includes('role="status"') &&
    rulesSource.includes("active?.season"),
  "HowToEarnXpView must handle error, loading, and active season states",
);
assert.ok(
  rulesSource.includes("formatCosmeticFrameLabel") &&
    rulesSource.includes("formatCosmeticStyleLabel") &&
    rulesSource.includes("formatDedupeFieldsPt") &&
    !rulesSource.includes("dedupeBy.join"),
  "HowToEarnXpView must localize cosmetic identifiers and dedupe fields in Portuguese",
);

// 5. /me mounts ProfileSeasonBadges for the authenticated user
assert.ok(
  mePageSource.includes("ProfileSeasonBadges") &&
    mePageSource.includes("userId={user.id}") &&
    mePageSource.includes("isOwnProfile"),
  "/me page must mount ProfileSeasonBadges for the authenticated user",
);

// 6. Pure helper logic edge cases
const {
  getSeasonLevelFromXp,
  getXpProgressPercent,
  getTierBadgeClass,
  formatCosmeticFrameLabel,
  formatCosmeticStyleLabel,
  formatDedupeFieldsPt,
} = await import("../src/lib/seasons-api.ts");

assert.equal(getSeasonLevelFromXp(0), 1);
assert.equal(getSeasonLevelFromXp(-50), 1);
assert.equal(getSeasonLevelFromXp(Number.NaN), 1);
assert.equal(getSeasonLevelFromXp(99), 1);
assert.equal(getSeasonLevelFromXp(100), 2);
assert.equal(getSeasonLevelFromXp(1100), 12);

assert.equal(getXpProgressPercent(0), 0);
assert.equal(getXpProgressPercent(-20), 0);
assert.equal(getXpProgressPercent(Number.NaN), 0);
assert.equal(getXpProgressPercent(45), 45);
assert.equal(getXpProgressPercent(250), 50);

assert.ok(getTierBadgeClass("Lendário").includes("amber"));
assert.ok(getTierBadgeClass("Aurora").includes("cyan"));
assert.ok(getTierBadgeClass("Safira").includes("sky"));
assert.ok(getTierBadgeClass("Cristal").includes("ice"));
assert.ok(getTierBadgeClass("Unknown").includes("ice"));

assert.equal(formatCosmeticFrameLabel(null), "padrão");
assert.equal(formatCosmeticFrameLabel("crystal"), "Cristal");
assert.equal(formatCosmeticFrameLabel("neon-ice"), "Gelo neon");
assert.equal(formatCosmeticFrameLabel("gold-ring"), "Anel dourado");
assert.equal(formatCosmeticFrameLabel("eclipse"), "Eclipse");
assert.equal(formatCosmeticFrameLabel("silver-mist"), "Silver mist");
assert.equal(formatCosmeticStyleLabel(null), "padrão");
assert.equal(formatCosmeticStyleLabel("ice-glow"), "Brilho de gelo");
assert.equal(formatCosmeticStyleLabel("aurora"), "Aurora");
assert.equal(formatCosmeticStyleLabel("prism"), "Prisma");
assert.equal(
  formatDedupeFieldsPt(["userId", "action", "source"]),
  "usuário, ação e origem",
);

console.log("test-seasons-logic: PASS");

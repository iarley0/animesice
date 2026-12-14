import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  canStackVipPackage,
  formatBrlCents,
  getRemainingVipDays,
  isAdblockRouteSuppressed,
  isUserAdFree,
  isUserPaidVip,
  isUserSupporterVipOnly,
} from "../src/features/vip/logic.ts";
import {
  getVipEvolutionTier,
  vipFrameClass,
  vipNameClass,
} from "../src/features/vip/cosmetics.ts";

const DAY_MS = 86_400_000;
const now = Date.parse("2026-12-14T00:00:00.000Z");

assert.equal(formatBrlCents(600), "R$\u00a06,00");
assert.equal(formatBrlCents(1620), "R$\u00a016,20");
assert.equal(formatBrlCents(6000), "R$\u00a060,00");

// Paid VIP vs Supporter VIP vs Admin ad-free
assert.equal(
  isUserPaidVip({ vipExpiresAt: new Date(now + 5 * DAY_MS).toISOString() }, now),
  true,
);
assert.equal(
  isUserPaidVip({ vipExpiresAt: new Date(now - 1000).toISOString(), isVip: true }, now),
  false,
);
assert.equal(
  isUserSupporterVipOnly(
    { supporterVipUntil: new Date(now + DAY_MS).toISOString() },
    now,
  ),
  true,
);
assert.equal(isUserAdFree({ role: "ADMIN" }, now), true);
assert.equal(isUserAdFree({ role: "SUPERADMIN" }, now), true);
assert.equal(
  isUserAdFree(
    { role: "USER", supporterVipUntil: new Date(now + DAY_MS).toISOString() },
    now,
  ),
  true,
);
assert.equal(
  isUserAdFree(
    { role: "USER", vipExpiresAt: new Date(now + DAY_MS).toISOString() },
    now,
  ),
  true,
);
assert.equal(isUserAdFree({ role: "USER", hasAdFree: true }, now), true);
assert.equal(isUserAdFree({ role: "USER" }, now), false);
assert.equal(isUserAdFree(null, now), false);

assert.equal(
  getRemainingVipDays(
    { vipExpiresAt: new Date(now + 30 * DAY_MS).toISOString() },
    now,
  ),
  30,
);

// 12-month (365-day) stack cap
assert.equal(canStackVipPackage(null, 30, 365, now), true);
assert.equal(
  canStackVipPackage(
    { vipExpiresAt: new Date(now + 335 * DAY_MS).toISOString() },
    30,
    365,
    now,
  ),
  true,
);
assert.equal(
  canStackVipPackage(
    { vipExpiresAt: new Date(now + 336 * DAY_MS).toISOString() },
    30,
    365,
    now,
  ),
  false,
);

// Route suppressions for adblock wall
for (const path of [
  "/vip",
  "/doacoes",
  "/entrar",
  "/cadastro",
  "/login",
  "/register",
  "/recuperar-senha",
  "/redefinir-senha",
  "/verificar-email",
  "/configuracoes",
  "/settings",
  "/admin",
  "/admin/vip",
]) {
  assert.equal(isAdblockRouteSuppressed(path), true, `should suppress ${path}`);
}
for (const path of ["/inicio", "/animes/naruto", "/mangas", "/gacha", "/administer"]) {
  assert.equal(isAdblockRouteSuppressed(path), false, `should allow ${path}`);
}

// SSR check for VipBadge
const renderedBadge = execFileSync(
  "bun",
  [
    "-e",
    `
      import React from "react";
      import { renderToStaticMarkup } from "react-dom/server";
      import { VipBadge } from "./src/features/vip/VipBadge.tsx";
      process.stdout.write(renderToStaticMarkup(React.createElement(VipBadge, { tier: "BASIC" })));
    `,
  ],
  { encoding: "utf8" },
);
assert.match(renderedBadge, /VIP/);

// Phase 2 VIP cosmetics, evolution tiers, and SSR VipBadge evolution check
assert.equal(getVipEvolutionTier(0).label, "Cristal");
assert.equal(getVipEvolutionTier(3).label, "Safira");
assert.equal(getVipEvolutionTier(6).label, "Aurora");
assert.equal(getVipEvolutionTier(12).label, "Lendário");

assert.match(vipNameClass("aurora", true), /bg-gradient-to-r/);
assert.equal(vipNameClass("aurora", false), "");
assert.equal(vipNameClass("unknown", true), "");

assert.match(vipFrameClass("neon-ice", true), /ring-2/);
assert.equal(vipFrameClass("neon-ice", false), "");
assert.equal(vipFrameClass("unknown", true), "");

const renderedLegendBadge = execFileSync(
  "bun",
  [
    "-e",
    `
      import React from "react";
      import { renderToStaticMarkup } from "react-dom/server";
      import { VipBadge } from "./src/features/vip/VipBadge.tsx";
      process.stdout.write(renderToStaticMarkup(React.createElement(VipBadge, { tier: "BASIC", months: 12 })));
    `,
  ],
  { encoding: "utf8" },
);
assert.match(renderedLegendBadge, /Lendário/);

const detectorSource = readFileSync("src/features/adblock/detectAdblock.ts", "utf8");
const wallSource = readFileSync("src/features/adblock/AdblockWallModal.tsx", "utf8");
const orderHookSource = readFileSync("src/features/vip/useVipOrder.ts", "utf8");
assert.match(detectorSource, /Googlebot/);
assert.match(detectorSource, /ADSENSE_SLOT/);
assert.match(wallSource, /Continuar mesmo assim/);
assert.match(wallSource, /aria-live="polite"/);
assert.match(orderHookSource, /adoptedFromOrderId: orderId/);

console.log("VIP logic and static component tests passed.");

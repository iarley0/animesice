import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  DONATION_PROMPT_DEFAULT_COOLDOWN_MS,
  DONATION_PROMPT_DEFAULT_DELAY_MS,
  formatBrlCents,
  formatSuggestedAmountsBrl,
  isDonationModalRouteSuppressed,
  isDonationPromptSuppressedByState,
  isUserSupporterVip,
  parseSuggestedAmountsBrl,
  resolveDonationPromptCooldownMs,
  resolveDonationPromptDelayMs,
  validateDonationMessage,
} from "../src/features/donations/logic.ts";

assert.equal(formatBrlCents(2000), "R$ 20,00");
assert.equal(formatBrlCents(1), "R$ 0,01");
assert.equal(formatBrlCents(999), "R$ 9,99");
assert.equal(formatBrlCents(100000), "R$ 1.000,00");
assert.deepEqual(parseSuggestedAmountsBrl("10,50"), [1050]);
assert.deepEqual(parseSuggestedAmountsBrl("5; 10,50; 20"), [500, 1050, 2000]);
assert.equal(parseSuggestedAmountsBrl("5; inválido"), null);
assert.equal(parseSuggestedAmountsBrl("5;;20"), null);
assert.equal(formatSuggestedAmountsBrl([500, 1050, 2000]), "5; 10,50; 20");

assert.equal(validateDonationMessage("Olá, comunidade!"), null);
assert.equal(validateDonationMessage("x".repeat(60)), null);
assert.match(validateDonationMessage("x".repeat(61)), /60/);
for (const message of ["<b>oi</b>", "<script>alert(1)</script>", "</div>"]) {
  assert.match(validateDonationMessage(message), /HTML/);
}
for (const url of [
  "https://example.com",
  "http://example.com",
  "example.com",
  "example.br",
  "www.example.com",
  "discord.gg/abc",
  "t.me/x",
  "site.com.br",
  "anime.net",
  "anime.org",
  "anime.gg",
  "anime.io",
  "anime.xyz",
  "anime.me",
  "anime.app",
  "anime.dev",
  "anime.site",
  "anime.online",
  "anime.blog",
  "anime.tv",
  "anime.cc",
]) {
  assert.match(validateDonationMessage(`Veja ${url}`), /Links/, `should reject ${url}`);
}
assert.equal(validateDonationMessage("palavra.ggish"), null);

assert.equal(isUserSupporterVip({ isSupporterVip: true }), true);
assert.equal(
  isUserSupporterVip(
    { isSupporterVip: true, supporterVipUntil: "2000-01-01" },
    Date.parse("2026-01-01"),
  ),
  false,
);
assert.equal(
  isUserSupporterVip(
    { isSupporterVip: false, supporterVipUntil: "2030-01-01" },
    Date.parse("2029-01-01"),
  ),
  true,
);
assert.equal(isUserSupporterVip({ supporterVipUntil: "" , isSupporterVip: true }), true);
assert.equal(isUserSupporterVip({ supporterVipUntil: "not-a-date", isSupporterVip: true }), false);
assert.equal(isUserSupporterVip({ supporterVipUntil: "2000-01-01" }), false);

for (const path of [
  "/doacoes",
  "/vip",
  "/admin",
  "/admin/doacoes",
  "/entrar",
  "/cadastro",
  "/login",
  "/register",
  "/recuperar-senha",
  "/redefinir-senha",
  "/verificar-email",
  "/configuracoes",
  "/settings",
  "/sala/noite-anime",
  "/room/noite-anime",
  "/animes/naruto/1",
  "/mangas/one-piece/ler/cap-1",
]) {
  assert.equal(isDonationModalRouteSuppressed(path), true, `should suppress ${path}`);
}
for (const path of [
  "/inicio",
  "/administer",
  "/usuarios/123",
  "/doacoes/ajuda",
  "/animes",
  "/animes/naruto",
  "/mangas",
  "/mangas/one-piece",
  "/sala",
]) {
  assert.equal(isDonationModalRouteSuppressed(path), false, `should allow ${path}`);
}

const sampleNow = Date.parse("2026-12-26T12:00:00.000Z");
assert.equal(isDonationPromptSuppressedByState(null, sampleNow), false);
assert.equal(isDonationPromptSuppressedByState("", sampleNow), false);
assert.equal(isDonationPromptSuppressedByState("invalid", sampleNow), false);
assert.equal(isDonationPromptSuppressedByState("dismissed", sampleNow), true);
assert.equal(
  isDonationPromptSuppressedByState(String(sampleNow + 60_000), sampleNow),
  true,
);
assert.equal(
  isDonationPromptSuppressedByState(String(sampleNow - 1), sampleNow),
  false,
);
assert.equal(resolveDonationPromptDelayMs(undefined), DONATION_PROMPT_DEFAULT_DELAY_MS);
assert.equal(resolveDonationPromptDelayMs(-1), DONATION_PROMPT_DEFAULT_DELAY_MS);
assert.equal(resolveDonationPromptDelayMs(0), 0);
assert.equal(resolveDonationPromptDelayMs(1500), 1500);
assert.equal(resolveDonationPromptDelayMs(20_000), 20_000);
assert.equal(
  resolveDonationPromptCooldownMs(undefined),
  DONATION_PROMPT_DEFAULT_COOLDOWN_MS,
);
assert.equal(resolveDonationPromptCooldownMs(-5), DONATION_PROMPT_DEFAULT_COOLDOWN_MS);
assert.equal(resolveDonationPromptCooldownMs(0), 0);
assert.equal(resolveDonationPromptCooldownMs(10), 10 * 60_000);
assert.equal(resolveDonationPromptCooldownMs(20_000), 20_000 * 60_000);

const donationsPage = readFileSync(
  new URL("../app/(app)/doacoes/page.tsx", import.meta.url),
  "utf8",
);
const expectedStatusLabels = {
  PENDING: "Aguardando pagamento",
  PAID: "Pagamento confirmado",
  EXPIRED: "PIX expirado",
  CANCELLED: "Cancelado",
  REVERSED: "Estornado",
};
for (const [status, label] of Object.entries(expectedStatusLabels)) {
  assert.match(
    donationsPage,
    new RegExp(`${status}:\\s*"${label}"`),
    `missing Portuguese status label for ${status}`,
  );
}

// Bun is already part of the project toolchain. It transpiles the TSX components
// and ReactDOMServer renders their initial state without a browser or new deps.
const rendered = execFileSync(
  "bun",
  [
    "-e",
    `
      import React from "react";
      import { renderToStaticMarkup } from "react-dom/server";
      import { DonationTabs } from "./src/features/donations/DonationTabs.tsx";
      import { DonationLeaderboardList } from "./src/features/donations/DonationLists.tsx";
      const entries = Array.from({ length: 5 }, (_, index) => ({
        rank: index + 1,
        displayName: "Doador " + (index + 1),
        userName: null,
        avatar: null,
        initial: "D",
        isVip: false,
        donationCount: 1,
        totalAmountCents: 500,
        latestMessage: null,
        latestConfirmedAt: "2026-01-01T12:00:00.000Z",
      }));
      const podiums = Object.fromEntries([0, 1, 2, 3, 5].map((count) => [
        count,
        renderToStaticMarkup(React.createElement(DonationLeaderboardList, { entries: entries.slice(0, count) })),
      ]));
      const tabs = renderToStaticMarkup(React.createElement(DonationTabs, {
        label: "Período do ranking",
        tabs: [
          { label: "Semana", content: React.createElement("p", null, "Semana") },
          { label: "Mês", content: React.createElement("p", null, "Mês") },
          { label: "Ano", content: React.createElement("p", null, "Ano") },
        ],
      }));
      process.stdout.write(JSON.stringify({ podiums, tabs }));
    `,
  ],
  { encoding: "utf8" },
);
const { podiums, tabs } = JSON.parse(rendered);
assert.match(podiums[0], /Ainda não há doações neste período/);
for (const count of [1, 2, 3, 5]) {
  assert.equal((podiums[count].match(/<li\b/g) ?? []).length, count);
}
const podiumOrder = (markup) =>
  [...markup.matchAll(/[🥇🥈🥉] (\dº lugar)/g)].map((match) => match[1]);
assert.deepEqual(podiumOrder(podiums[1]), ["1º lugar"]);
assert.deepEqual(podiumOrder(podiums[2]), ["1º lugar", "2º lugar"]);
assert.deepEqual(
  podiumOrder(podiums[3]),
  ["2º lugar", "1º lugar", "3º lugar"],
);
assert.match(podiums[5], /#4/);
assert.match(podiums[5], /#5/);
for (const color of ["border-amber-300/60", "border-slate-300/50", "border-orange-500/50"]) {
  assert.match(podiums[3], new RegExp(color.replace(/[/.]/g, "\\$&")));
}

assert.match(tabs, /role="tablist" aria-label="Período do ranking"/);
const tabTags = [...tabs.matchAll(/<button\b[^>]*role="tab"[^>]*>/g)].map((match) => match[0]);
const panelTags = [...tabs.matchAll(/<div\b(?=[^>]*role="tabpanel")[^>]*>/g)].map((match) => match[0]);
assert.equal(tabTags.length, 3);
assert.equal(panelTags.length, 3);
const attribute = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
for (let index = 0; index < tabTags.length; index++) {
  assert.equal(attribute(tabTags[index], "aria-controls"), attribute(panelTags[index], "id"));
  assert.equal(attribute(panelTags[index], "aria-labelledby"), attribute(tabTags[index], "id"));
}
assert.equal(attribute(tabTags[0], "aria-selected"), "true");
assert.equal(attribute(tabTags[0], "tabindex"), "0");
assert.equal(attribute(tabTags[1], "tabindex"), "-1");
assert.match(panelTags[1], /hidden=""/);

const transactionSource = readFileSync("src/features/donations/useDonationTransaction.ts", "utf8");
const checkoutSource = readFileSync("src/features/donations/DonationFormCard.tsx", "utf8");
const vipSource = readFileSync("src/features/donations/useSupporterVip.ts", "utf8");
const adminSource = readFileSync("app/admin/doacoes/page.tsx", "utf8");
assert.match(transactionSource, /setOwnedTx\(null\);\s*setError\("Sua sessão expirou/);
assert.match(transactionSource, /setErrorKind\("transient"\)/);
assert.match(transactionSource, /result === "TRANSIENT"/);
assert.match(transactionSource, /adoptedFromTxId: txId/);
assert.match(transactionSource, /ownedTx\.adoptedFromTxId === txId/);
assert.match(checkoutSource, /mountedRef\.current/);
assert.match(checkoutSource, /onTransaction\(transaction, currentUserId\)/);
assert.match(checkoutSource, /activeTxId/);
assert.match(vipSource, /const schedule = \(\) =>/);
assert.match(vipSource, /Math\.min\(remaining, MAX_TIMEOUT\)/);
assert.match(adminSource, /listAbortRef\.current\?\.abort\(\)/);
assert.match(adminSource, /sequence\.current \+= 1/);

const donationPromptSource = readFileSync("src/features/donations/DonationModal.tsx", "utf8");
const donationPromptJsx = donationPromptSource.slice(donationPromptSource.lastIndexOf("  return ("));
assert.doesNotMatch(donationPromptJsx, /<Modal\b/);
assert.doesNotMatch(donationPromptJsx, /aria-modal/);
assert.doesNotMatch(donationPromptJsx, /role="dialog"/);
assert.doesNotMatch(donationPromptSource, /Limite diário atingido/);
assert.doesNotMatch(donationPromptSource, /Fechar disponível em/);
assert.match(donationPromptJsx, /Apoio opcional/);
assert.match(donationPromptJsx, /Agora não/);
assert.match(donationPromptJsx, /Não mostrar mais/);

console.log("Donation logic and static component tests passed.");

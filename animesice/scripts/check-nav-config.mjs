import assert from "node:assert/strict";
import {
  COMMUNITY_LINKS,
  DESKTOP_DIRECT_LINKS,
  DISCORD_INVITE_URL,
  MOBILE_TABS,
  MORE_SHEET_EXPLORE_LINKS,
  MORE_SHEET_SECTIONS,
  getMoreAccountLinks,
  isCommunityRoute,
  isMoreRoute,
  isNavPathActive,
  shouldHideMobileTabBar,
} from "../src/lib/nav-config.ts";

// 1. Desktop direct links: exatamente 6, sem "Animes" e com Mangás direto
assert.equal(DESKTOP_DIRECT_LINKS.length, 6);
assert.deepEqual(
  DESKTOP_DIRECT_LINKS.map((item) => ({ title: item.title, href: item.href })),
  [
    { title: "Início", href: "/inicio" },
    { title: "Catálogo", href: "/buscar" },
    { title: "Agenda", href: "/calendario" },
    { title: "Mangás", href: "/mangas" },
    { title: "Salas", href: "/sala" },
    { title: "Gacha", href: "/gacha" },
  ],
);

// 2. Menu Comunidade: 10 itens internos + 1 Discord externo, sem duplicação
assert.equal(COMMUNITY_LINKS.length, 11);
const expectedCommunityTitles = [
  "Feed",
  "Listas",
  "Clubes",
  "Ranking",
  "Evento",
  "Blog",
  "Pedidos",
  "Sugestões",
  "VIP",
  "Doações",
  "Discord",
];
assert.deepEqual(
  COMMUNITY_LINKS.map((item) => item.title),
  expectedCommunityTitles,
);
const communityHrefs = COMMUNITY_LINKS.map((item) => item.href);
assert.equal(
  new Set(communityHrefs).size,
  communityHrefs.length,
  "expected unique hrefs in COMMUNITY_LINKS",
);
const discordItems = COMMUNITY_LINKS.filter((item) => item.icon === "discord");
assert.equal(discordItems.length, 1);
assert.equal(discordItems[0].href, DISCORD_INVITE_URL);
assert.equal(discordItems[0].external, true);

// 3. Mobile tabs: exatamente 5 abas
assert.equal(MOBILE_TABS.length, 5);
assert.deepEqual(
  MOBILE_TABS.map((tab) => ({ label: tab.label, href: tab.href })),
  [
    { label: "Início", href: "/inicio" },
    { label: "Buscar", href: "/buscar" },
    { label: "Agenda", href: "/calendario" },
    { label: "Biblioteca", href: "/biblioteca" },
    { label: "Mais", href: null },
  ],
);

// 4. Nenhuma rota legada (/settings, /login, /register) em nav-config
const LEGACY_ROUTES = new Set(["/settings", "/login", "/register"]);
const guestAccount = getMoreAccountLinks({
  authenticated: false,
  privileged: false,
});
const userAccount = getMoreAccountLinks({
  authenticated: true,
  privileged: false,
});
const adminAccount = getMoreAccountLinks({
  authenticated: true,
  privileged: true,
});
assert.equal(
  userAccount.some((l) => l.href === "/admin"),
  false,
);
assert.equal(
  adminAccount.some((l) => l.href === "/admin"),
  true,
);
assert.equal(
  guestAccount.some((l) => l.href === "/entrar"),
  true,
);
assert.equal(
  guestAccount.some((l) => l.href === "/cadastro"),
  true,
);

const allConfiguredHrefs = [
  ...DESKTOP_DIRECT_LINKS.map((l) => l.href),
  ...COMMUNITY_LINKS.map((l) => l.href),
  ...MOBILE_TABS.flatMap((t) => (t.href ? [t.href] : [])),
  ...MORE_SHEET_EXPLORE_LINKS.map((l) => l.href),
  ...MORE_SHEET_SECTIONS.flatMap((s) => s.links.map((l) => l.href)),
  ...guestAccount.map((l) => l.href),
  ...userAccount.map((l) => l.href),
  ...adminAccount.map((l) => l.href),
];
for (const href of allConfiguredHrefs) {
  assert.equal(
    LEGACY_ROUTES.has(href),
    false,
    `legacy route found in nav-config: ${href}`,
  );
}

// 5. Helpers isNavPathActive, isCommunityRoute, isMoreRoute, shouldHideMobileTabBar
assert.equal(isNavPathActive("/inicio", "/inicio"), true);
assert.equal(isNavPathActive("/inicio/extra", "/inicio"), false);
assert.equal(isNavPathActive("/buscar", "/buscar"), true);
assert.equal(isNavPathActive("/buscar/avancado", "/buscar"), true);
assert.equal(isNavPathActive("/biblioteca", "/biblioteca"), true);
assert.equal(isNavPathActive("/biblioteca-mangas", "/biblioteca"), false);
assert.equal(isNavPathActive("/biblioteca-mangas", "/biblioteca-mangas"), true);
assert.equal(isNavPathActive("/mangas/naruto", "/mangas"), true);
assert.equal(isNavPathActive(DISCORD_INVITE_URL, DISCORD_INVITE_URL), false);

assert.equal(isCommunityRoute("/comunidade/feed"), true);
assert.equal(isCommunityRoute("/comunidade/clubes/123"), true);
assert.equal(isCommunityRoute("/evento"), true);
assert.equal(isCommunityRoute("/blog/post-1"), true);
assert.equal(isCommunityRoute("/vip"), true);
assert.equal(isCommunityRoute("/doacoes"), true);
assert.equal(isCommunityRoute("/inicio"), false);
assert.equal(isCommunityRoute("/mangas"), false);

// Rotas diretas da tab bar não ativam "Mais"
assert.equal(isMoreRoute("/inicio"), false);
assert.equal(isMoreRoute("/buscar"), false);
assert.equal(isMoreRoute("/calendario"), false);
assert.equal(isMoreRoute("/biblioteca"), false);
assert.equal(isMoreRoute("/biblioteca/favoritos"), false);

// Rotas do sheet ativam "Mais"
for (const path of [
  "/mangas",
  "/mangas/one-piece",
  "/biblioteca-mangas",
  "/sala",
  "/sala/abc",
  "/comunidade/feed",
  "/comunidade/listas",
  "/comunidade/clubes",
  "/comunidade/ranking",
  "/comunidade/pedidos",
  "/comunidade/sugestoes",
  "/evento",
  "/blog",
  "/vip",
  "/doacoes",
  "/configuracoes",
  "/entrar",
  "/cadastro",
  "/admin",
]) {
  assert.equal(isMoreRoute(path), true, `expected isMoreRoute(${path}) === true`);
}

assert.equal(shouldHideMobileTabBar("/gacha"), true);
assert.equal(shouldHideMobileTabBar("/gacha/cartas"), true);
assert.equal(shouldHideMobileTabBar("/mangas/foo/ler/1"), true);
assert.equal(shouldHideMobileTabBar("/mangas/foo"), false);
assert.equal(shouldHideMobileTabBar("/inicio"), false);

console.log("All nav-config checks passed successfully!");

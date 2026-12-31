export const DISCORD_INVITE_URL = "https://discord.gg/jnwvQhtABa";

export type NavIconKey =
  | "home"
  | "buscar"
  | "calendario"
  | "mangas"
  | "biblioteca"
  | "salas"
  | "gacha"
  | "feed"
  | "listas"
  | "clubes"
  | "ranking"
  | "evento"
  | "blog"
  | "pedidos"
  | "sugestoes"
  | "vip"
  | "doacoes"
  | "discord"
  | "config"
  | "admin"
  | "login"
  | "register"
  | "mais";

export interface NavItemConfig {
  readonly href: string;
  readonly title: string;
  readonly icon: NavIconKey;
  readonly external?: boolean;
  readonly exact?: boolean;
}

export interface NavSectionConfig {
  readonly id: "explorar" | "comunidade" | "conta";
  readonly title: string;
  readonly links: readonly NavItemConfig[];
}

export interface MobileTabConfig {
  readonly id: "inicio" | "buscar" | "calendario" | "biblioteca" | "mais";
  readonly label: string;
  readonly href: string | null;
  readonly icon: NavIconKey;
}

export const DESKTOP_DIRECT_LINKS: readonly NavItemConfig[] = [
  { href: "/inicio", title: "Início", icon: "home", exact: true },
  { href: "/buscar", title: "Catálogo", icon: "buscar" },
  { href: "/calendario", title: "Agenda", icon: "calendario" },
  { href: "/mangas", title: "Mangás", icon: "mangas" },
  { href: "/sala", title: "Salas", icon: "salas" },
  { href: "/gacha", title: "Gacha", icon: "gacha" },
];

export const COMMUNITY_LINKS: readonly NavItemConfig[] = [
  { href: "/comunidade/feed", title: "Feed", icon: "feed" },
  { href: "/comunidade/listas", title: "Listas", icon: "listas" },
  { href: "/comunidade/clubes", title: "Clubes", icon: "clubes" },
  { href: "/comunidade/ranking", title: "Ranking", icon: "ranking" },
  { href: "/evento", title: "Evento", icon: "evento" },
  { href: "/blog", title: "Blog", icon: "blog" },
  { href: "/comunidade/pedidos", title: "Pedidos", icon: "pedidos" },
  { href: "/comunidade/sugestoes", title: "Sugestões", icon: "sugestoes" },
  { href: "/vip", title: "VIP", icon: "vip" },
  { href: "/doacoes", title: "Doações", icon: "doacoes" },
  {
    href: DISCORD_INVITE_URL,
    title: "Discord",
    icon: "discord",
    external: true,
  },
];

export const MOBILE_TABS: readonly MobileTabConfig[] = [
  { id: "inicio", label: "Início", href: "/inicio", icon: "home" },
  { id: "buscar", label: "Buscar", href: "/buscar", icon: "buscar" },
  { id: "calendario", label: "Agenda", href: "/calendario", icon: "calendario" },
  {
    id: "biblioteca",
    label: "Biblioteca",
    href: "/biblioteca",
    icon: "biblioteca",
  },
  { id: "mais", label: "Mais", href: null, icon: "mais" },
];

export const MORE_SHEET_EXPLORE_LINKS: readonly NavItemConfig[] = [
  { href: "/mangas", title: "Mangás", icon: "mangas" },
  {
    href: "/biblioteca-mangas",
    title: "Biblioteca de mangás",
    icon: "biblioteca",
  },
  { href: "/sala", title: "Salas", icon: "salas" },
  { href: "/gacha", title: "Gacha", icon: "gacha" },
];

export const MORE_SHEET_SECTIONS: readonly NavSectionConfig[] = [
  {
    id: "explorar",
    title: "Explorar",
    links: MORE_SHEET_EXPLORE_LINKS,
  },
  {
    id: "comunidade",
    title: "Comunidade",
    links: COMMUNITY_LINKS,
  },
];

const EXTRA_MORE_ROUTE_PREFIXES: readonly string[] = [
  "/comunidade",
  "/configuracoes",
  "/settings",
  "/entrar",
  "/login",
  "/cadastro",
  "/register",
  "/me",
  "/admin",
  "/top",
  "/tendencias",
  "/lancamentos",
  "/aleatorio",
  "/generos",
  "/importar",
];

export function getMoreAccountLinks({
  authenticated,
  privileged,
}: {
  authenticated: boolean;
  privileged: boolean;
}): readonly NavItemConfig[] {
  if (authenticated) {
    return [
      { href: "/configuracoes", title: "Configurações", icon: "config" },
      { href: "/biblioteca", title: "Minha biblioteca", icon: "biblioteca" },
      ...(privileged
        ? [{ href: "/admin", title: "Admin", icon: "admin" as const }]
        : []),
    ];
  }

  return [
    { href: "/biblioteca", title: "Minha biblioteca", icon: "biblioteca" },
    { href: "/entrar", title: "Entrar", icon: "login" },
    { href: "/cadastro", title: "Cadastrar", icon: "register" },
  ];
}

export function isNavPathActive(pathname: string, href: string): boolean {
  if (!href || /^https?:\/\//i.test(href)) return false;
  const cleanHref = href.split(/[?#]/)[0] || "/";
  if (cleanHref === "/" || cleanHref === "/inicio") {
    return pathname === cleanHref;
  }
  return pathname === cleanHref || pathname.startsWith(`${cleanHref}/`);
}

export function isCommunityRoute(pathname: string): boolean {
  if (isNavPathActive(pathname, "/comunidade")) return true;
  return COMMUNITY_LINKS.some(
    (link) => !link.external && isNavPathActive(pathname, link.href),
  );
}

export function isMoreRoute(pathname: string): boolean {
  if (
    MOBILE_TABS.some(
      (tab) => tab.href !== null && isNavPathActive(pathname, tab.href),
    )
  ) {
    return false;
  }

  if (
    MORE_SHEET_EXPLORE_LINKS.some((link) => isNavPathActive(pathname, link.href))
  ) {
    return true;
  }

  if (
    COMMUNITY_LINKS.some(
      (link) => !link.external && isNavPathActive(pathname, link.href),
    )
  ) {
    return true;
  }

  return EXTRA_MORE_ROUTE_PREFIXES.some((prefix) =>
    isNavPathActive(pathname, prefix),
  );
}

export function shouldHideMobileTabBar(pathname: string): boolean {
  return (
    pathname === "/gacha" ||
    pathname.startsWith("/gacha/") ||
    /\/mangas\/[^/]+\/ler\//.test(pathname)
  );
}

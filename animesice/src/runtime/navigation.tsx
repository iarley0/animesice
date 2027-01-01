import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";

const Path = createContext("/");
const mediaType = "application/vnd.rustjx.page+json";
const queryChange = "animesice:query";
type Page = { buildId: string; view: string; lang: string; props: unknown };
type Mode = "push" | "replace" | "pop";
let displayed = "";
let renderedSearch = "";
let historyPatched = false;
let pending: AbortController | undefined;
let visit: (url: URL, mode: Mode) => void;

export function NavigationProvider({ path, children }: { path: string; children: ReactNode }) {
  return <Path.Provider value={path}>{children}</Path.Provider>;
}

export function usePathname() {
  return useContext(Path).split("?", 1)[0];
}

function listen(notify: () => void) {
  window.addEventListener(queryChange, notify);
  return () => window.removeEventListener(queryChange, notify);
}

export function useSearchParams() {
  const path = useContext(Path);
  const search = useSyncExternalStore(
    listen,
    () => location.search,
    () => path.includes("?") ? path.slice(path.indexOf("?")) : "",
  );
  return useMemo(() => new URLSearchParams(search), [search]);
}

// A troca de aba/página de uma lista local não precisa recarregar os dados de SSR.
export function updateQuery(href: string, replace = false) {
  history[replace ? "replaceState" : "pushState"]({ __rustjx: "query" }, "", href);
  if (!historyPatched) {
    displayed = location.pathname + location.search;
    window.dispatchEvent(new Event(queryChange));
  }
}

function navigate(href: string, mode: Mode) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin || url.username || url.password) return;
  if (visit) visit(url, mode);
  else if (mode === "replace") location.replace(url.href);
  else location.assign(url.href);
}

const router = {
  push: (href: string) => navigate(href, "push"),
  replace: (href: string) => navigate(href, "replace"),
  refresh() {
    // Uma navegação recém-disparada já requisita o estado atual do destino.
    if (!pending) navigate(location.href, "replace");
  },
};

export function useRouter() {
  return router;
}

function getPage(url: URL, signal?: AbortSignal) {
  return fetch(url, {
    headers: { Accept: mediaType },
    mode: "same-origin",
    signal,
  });
}

export function prefetchPage(link: HTMLAnchorElement) {
  if (link.origin !== location.origin || link.pathname + link.search === displayed) return;
  // Deixa o cache HTTP aplicar Vary: Accept e no-store inclusive nos prefetches.
  void getPage(new URL(link.href)).then(r => r.arrayBuffer()).catch(() => {});
}

const lastRouteKey = "animesice:last-route";
const lastRouteMaxAgeMs = 30 * 60 * 1000;
const explicitHomeKey = "animesice:explicit-home";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  } catch {}
  if ((navigator as { standalone?: boolean }).standalone === true) return true;
  if (typeof document !== "undefined" && document.referrer.startsWith("android-app://")) return true;
  return false;
}

function normalizeInternalRoute(rawPath: string): string | null {
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) return null;
  try {
    const parsed = new URL(rawPath, "https://animesice.local");
    if (parsed.origin !== "https://animesice.local") return null;
    if (parsed.pathname === "/") return null;
    parsed.searchParams.delete("__chunk_retry");
    return parsed.pathname + parsed.search;
  } catch {
    return null;
  }
}

function saveLastRoute(pathOverride?: string) {
  const candidate = pathOverride ?? (displayed || (location.pathname + location.search));
  const normalized = normalizeInternalRoute(candidate);
  if (!normalized) return;
  try {
    localStorage.setItem(lastRouteKey, JSON.stringify({ path: normalized, at: Date.now() }));
  } catch {}
}

function readRecentLastRoute(): string | null {
  try {
    const raw = localStorage.getItem(lastRouteKey);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { path?: unknown; at?: unknown };
    const now = Date.now();
    if (
      typeof saved.path !== "string" ||
      typeof saved.at !== "number" ||
      !Number.isFinite(saved.at) ||
      saved.at > now ||
      now - saved.at > lastRouteMaxAgeMs
    ) {
      localStorage.removeItem(lastRouteKey);
      return null;
    }
    const normalized = normalizeInternalRoute(saved.path);
    if (!normalized) {
      localStorage.removeItem(lastRouteKey);
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

// A CSP só muda com o documento, inclusive ao voltar pelo histórico.
function scriptPolicy(path: string) {
  if (path === "/admin/gacha/animacao") return "editor";
  return path === "/admin" || path.startsWith("/admin/") ? "admin" : "public";
}

export function startNavigation<P extends Page>(
  initial: P,
  render: (page: P, path: string, signal: AbortSignal) => Promise<void>,
) {
  const policy = scriptPolicy(location.pathname);
  displayed = location.pathname + location.search;
  renderedSearch = location.search;
  if (location.pathname !== "/") {
    try {
      sessionStorage.removeItem(explicitHomeKey);
    } catch {}
    saveLastRoute(displayed);
  }
  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);
  if (history.state == null) {
    origReplace({ __rustjx: "visit" }, "", location.href);
  }
  if (!historyPatched) {
    historyPatched = true;
    const wrap = (orig: History["pushState"]): History["pushState"] =>
      function (this: History, state, unused, url) {
        const prev = location.pathname + location.search;
        const displayedPathname = displayed.split("?", 1)[0];
        orig(state, unused, url);
        const next = location.pathname + location.search;
        const isAppState =
          state != null &&
          typeof state === "object" &&
          "__rustjx" in (state as Record<string, unknown>);
        if (
          location.pathname === displayedPathname &&
          isAppState &&
          next !== prev &&
          next !== displayed
        ) {
          displayed = next;
          queueMicrotask(() => window.dispatchEvent(new Event(queryChange)));
        }
      };
    history.pushState = wrap(origPush);
    history.replaceState = wrap(origReplace);
  }
  visit = async (url, mode) => {
    if (url.pathname === "/" && (mode === "push" || mode === "pop")) {
      try {
        sessionStorage.setItem(explicitHomeKey, "1");
        localStorage.removeItem(lastRouteKey);
      } catch {}
    } else if (url.pathname !== "/") {
      try {
        sessionStorage.removeItem(explicitHomeKey);
      } catch {}
    }
    pending?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    pending = controller;
    let replace = mode !== "push";
    try {
      const response = await getPage(url, signal);
      if ((!response.ok && ![404, 502, 503].includes(response.status)) ||
          response.headers.get("content-type")?.split(";")[0] !== mediaType) {
        throw new Error("A rota requer navegação de documento");
      }
      const page: P & { head: string } = await response.json();
      if (signal.aborted) return;
      const target = new URL(response.url);
      if (target.origin !== location.origin || scriptPolicy(target.pathname) !== policy ||
          !initial.buildId || page.buildId !== initial.buildId ||
          typeof page.head !== "string" || typeof page.lang !== "string") {
        throw new Error("Documento incompatível");
      }
      target.hash = url.hash;
      const path = target.pathname + target.search;
      const changed = target.pathname !== displayed.split("?", 1)[0];
      if (mode !== "pop" || target.href !== location.href) {
        (replace ? origReplace : origPush)({ __rustjx: "visit" }, "", target.href);
        replace = true;
      }
      await render(page, path, signal);
      if (signal.aborted) return;
      displayed = path;
      renderedSearch = target.search;
      if (target.pathname !== "/") saveLastRoute(path);
      window.dispatchEvent(new Event(queryChange));
      const template = document.createElement("template");
      template.innerHTML = page.head;
      document.head.querySelectorAll("[data-rustjx-head]").forEach(node => node.remove());
      document.head.append(template.content);
      document.documentElement.lang = page.lang;
      document.getElementById("props")!.textContent = JSON.stringify(page).replace(/</g, "\\u003c");
      if (mode !== "pop" && changed) {
        const heading = document.querySelector<HTMLElement>("main h1");
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }
      if (target.hash) document.getElementById(decodeURIComponent(target.hash.slice(1)))?.scrollIntoView();
      else if (mode === "push") window.scrollTo(0, 0);
    } catch {
      if (!signal.aborted) {
        if (replace) location.replace(url.href);
        else location.assign(url.href);
      }
    } finally {
      if (pending === controller) pending = undefined;
    }
  };
  window.addEventListener("popstate", (event) => {
    pending?.abort();
    const next = location.pathname + location.search;
    const samePathname = location.pathname === displayed.split("?", 1)[0];
    const isVisitEntry = (event.state as { __rustjx?: string } | null)?.__rustjx === "visit";
    if (samePathname && !isVisitEntry) {
      if (next !== displayed) {
        displayed = next;
        window.dispatchEvent(new Event(queryChange));
      }
      return;
    }
    if (!samePathname || (isVisitEntry && location.search !== renderedSearch)) {
      navigate(location.href, "pop");
    } else if (next !== displayed) {
      displayed = next;
      window.dispatchEvent(new Event(queryChange));
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveLastRoute();
    }
  });
  window.addEventListener("pagehide", () => {
    saveLastRoute();
    pending?.abort();
  });
  window.addEventListener("pageshow", event => {
    document.documentElement.hidden = false;
    if (event.persisted) {
      displayed = location.pathname + location.search;
      renderedSearch = location.search;
      if (location.pathname !== "/") saveLastRoute(displayed);
    }
  });
  if (isStandaloneMode() && location.pathname === "/" && !location.search) {
    let explicitHome = false;
    try {
      explicitHome = sessionStorage.getItem(explicitHomeKey) === "1";
    } catch {}
    if (!explicitHome) {
      const saved = readRecentLastRoute();
      if (saved) navigate(saved, "replace");
    }
  }
}

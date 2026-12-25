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
  history[replace ? "replaceState" : "pushState"](null, "", href);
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

function saveLastRoute() {
  const path = location.pathname + location.search;
  if (location.pathname === "/") return;
  try {
    localStorage.setItem(lastRouteKey, JSON.stringify({ path, at: Date.now() }));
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
    if (!saved.path.startsWith("/") || saved.path.startsWith("//") || saved.path === "/") {
      localStorage.removeItem(lastRouteKey);
      return null;
    }
    return saved.path;
  } catch {
    return null;
  }
}

export function startNavigation<P extends Page>(
  initial: P,
  render: (page: P, path: string, signal: AbortSignal) => Promise<void>,
) {
  displayed = location.pathname + location.search;
  renderedSearch = location.search;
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
        orig(state, unused, url);
        const next = location.pathname + location.search;
        if (next !== prev && next !== displayed) {
          displayed = next;
          queueMicrotask(() => window.dispatchEvent(new Event(queryChange)));
        }
      };
    history.pushState = wrap(origPush);
    history.replaceState = wrap(origReplace);
  }
  visit = async (url, mode) => {
    if (url.pathname === "/" && mode === "push") {
      try {
        sessionStorage.setItem(explicitHomeKey, "1");
        localStorage.removeItem(lastRouteKey);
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
      if (target.origin !== location.origin || !initial.buildId || page.buildId !== initial.buildId ||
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
    } else {
      displayed = next;
      window.dispatchEvent(new Event(queryChange));
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveLastRoute();
    }
  });
  window.addEventListener("pagehide", event => {
    saveLastRoute();
    pending?.abort();
    if (event.persisted) document.documentElement.hidden = true;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      document.documentElement.hidden = false;
      displayed = location.pathname + location.search;
      renderedSearch = location.search;
    }
  });
  if (isStandaloneMode() && location.pathname === "/") {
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

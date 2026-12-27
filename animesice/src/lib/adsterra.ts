export const ADSTERRA_SCRIPTS = {
  popunder: {
    id: "popunder",
    url: "https://abscloud.org/1/be7d470938b101d1882ffe14163cc7d1",
  },
  socialBar: {
    id: "social-bar",
    url: "https://bauval.org/14/acf7e0b33080a548899107da5a4f9776",
  },
} as const;

export type AdsterraScriptId = keyof typeof ADSTERRA_SCRIPTS;

export const ADSTERRA_SCRIPT_ATTR = "data-adsterra";

const SUPPRESSED_EXACT_ROUTES = new Set([
  "/admin",
  "/entrar",
  "/cadastro",
  "/login",
  "/register",
  "/recuperar-senha",
  "/redefinir-senha",
  "/verificar-email",
  "/configuracoes",
  "/settings",
  "/vip",
  "/doacoes",
  "/perfil/editar",
  "/minha-conta",
]);

const SUPPRESSED_ROUTE_PATTERNS = [
  /^\/admin(\/|$)/,
  /^\/sala(\/|$)/,
  /^\/room(\/|$)/,
  /^\/configuracoes(\/|$)/,
  /^\/settings(\/|$)/,
  /^\/perfil\/editar(\/|$)/,
  /^\/entrar(\/|$)/,
  /^\/cadastro(\/|$)/,
  /^\/recuperar-senha(\/|$)/,
  /^\/redefinir-senha(\/|$)/,
  /^\/verificar-email(\/|$)/,
];

export const ADFREE_COOKIE_NAME = "animesice_adfree";

export function isAdFreeCookiePresent(cookieString?: string): boolean {
  const source =
    cookieString ?? (typeof document !== "undefined" ? document.cookie : "");
  if (!source) return false;
  return source
    .split(";")
    .some((part) => part.trim() === `${ADFREE_COOKIE_NAME}=1`);
}

export function isAdsterraRouteSuppressed(pathname: string | null | undefined): boolean {
  if (!pathname) return true;
  const clean = pathname.split("?")[0]?.split("#")[0] ?? "";
  if (!clean) return true;
  if (SUPPRESSED_EXACT_ROUTES.has(clean)) return true;
  return SUPPRESSED_ROUTE_PATTERNS.some((pattern) => pattern.test(clean));
}

export interface DesktopPopunderEnv {
  innerWidth?: number;
  userAgent?: string;
  hasCoarsePointer?: boolean;
  isStandalone?: boolean;
  isWebView?: boolean;
}

export function detectIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  } catch {
    // ignore
  }
  if (typeof navigator !== "undefined" && (navigator as { standalone?: boolean }).standalone === true) {
    return true;
  }
  if (typeof document !== "undefined" && document.referrer?.startsWith("android-app://")) {
    return true;
  }
  return false;
}

export function detectIsWebView(userAgent: string): boolean {
  if (!userAgent) return false;
  return /; wv\)|\bWebView\b|\bFBAN\b|\bFBAV\b|\bInstagram\b|\bLine\/\d/i.test(userAgent);
}

export function detectIsMobileUserAgent(userAgent: string): boolean {
  if (!userAgent) return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(userAgent);
}

export function isDesktopPopunderEligible(env?: DesktopPopunderEnv): boolean {
  const width =
    env?.innerWidth ?? (typeof window !== "undefined" ? window.innerWidth : 0);
  const userAgent =
    env?.userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const hasCoarsePointer =
    env?.hasCoarsePointer ??
    (typeof window !== "undefined"
      ? Boolean(window.matchMedia?.("(pointer: coarse)").matches)
      : false);
  const isStandalone = env?.isStandalone ?? detectIsStandalone();
  const isWebView = env?.isWebView ?? detectIsWebView(userAgent);

  if (isStandalone || isWebView) return false;
  if (hasCoarsePointer) return false;
  if (detectIsMobileUserAgent(userAgent)) return false;
  if (width < 768) return false;
  return true;
}

export function removeOwnedAdsterraScripts(): void {
  if (typeof document === "undefined") return;
  const scripts = document.querySelectorAll(`script[${ADSTERRA_SCRIPT_ATTR}]`);
  scripts.forEach((node) => {
    node.parentNode?.removeChild(node);
  });
}

export function injectAdsterraScript(
  key: AdsterraScriptId,
): HTMLScriptElement | null {
  if (typeof document === "undefined") return null;
  const config = ADSTERRA_SCRIPTS[key];
  const existing = document.querySelector(
    `script[${ADSTERRA_SCRIPT_ATTR}="${config.id}"]`,
  );
  if (existing) return existing as HTMLScriptElement;

  const script = document.createElement("script");
  script.src = config.url;
  script.async = true;
  script.setAttribute("data-cfasync", "false");
  script.setAttribute(ADSTERRA_SCRIPT_ATTR, config.id);
  (document.head || document.documentElement).appendChild(script);
  return script;
}

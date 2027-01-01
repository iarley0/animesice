import { api, type PublicSettings } from "@/lib/api";
import {
  EXOCLICK_DELEGATE_CH_MAGSRV,
  EXOCLICK_DELEGATE_CH_PEMSRV,
} from "@/lib/exoclick-popmagic";

export const ADFREE_COOKIE_NAME = "animesice_adfree";
export const MONETAG_SCRIPT_URL = "https://al5sm.com/tag.min.js";
export const MONETAG_DEFAULT_ZONE =
  (typeof process !== "undefined" && process.env?.PUBLIC_MONETAG_ZONE) ||
  "12367722";

const SUPPRESSED_EXACT_ROUTES = new Set([
  "/admin",
  "/entrar",
  "/login",
  "/cadastro",
  "/registrar",
  "/register",
  "/esqueci-senha",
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
  /^\/login(\/|$)/,
  /^\/cadastro(\/|$)/,
  /^\/registrar(\/|$)/,
  /^\/esqueci-senha(\/|$)/,
  /^\/recuperar-senha(\/|$)/,
  /^\/redefinir-senha(\/|$)/,
  /^\/verificar-email(\/|$)/,
];

const WATCH2GETHER_ROUTE_PATTERN = /^\/(room|sala)(\/|$)/;

function cleanPathname(pathname: string | null | undefined): string {
  if (!pathname) return "";
  return pathname.split("?")[0]?.split("#")[0] ?? "";
}

export function isAdFreeCookiePresent(cookieString?: string): boolean {
  const source =
    cookieString ?? (typeof document !== "undefined" ? document.cookie : "");
  if (!source) return false;
  return source
    .split(";")
    .some((part) => part.trim() === `${ADFREE_COOKIE_NAME}=1`);
}

export function isWatch2GetherRoute(
  pathname: string | null | undefined,
): boolean {
  const clean = cleanPathname(pathname);
  if (!clean) return false;
  return WATCH2GETHER_ROUTE_PATTERN.test(clean);
}

export function isAdsRouteSuppressed(
  pathname: string | null | undefined,
): boolean {
  const clean = cleanPathname(pathname);
  if (!clean) return true;
  if (SUPPRESSED_EXACT_ROUTES.has(clean)) return true;
  return SUPPRESSED_ROUTE_PATTERNS.some((pattern) => pattern.test(clean));
}

export function isMobileUserAgent(ua?: string): boolean {
  const userAgent =
    ua ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  if (!userAgent) return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    userAgent,
  );
}

export function isMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(max-width: 1024px)").matches) return true;
    if (window.matchMedia?.("(pointer: coarse)").matches) return true;
  } catch {
    // ignore
  }
  return false;
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  } catch {
    // ignore
  }
  if (
    typeof navigator !== "undefined" &&
    (navigator as { standalone?: boolean }).standalone === true
  ) {
    return true;
  }
  if (
    typeof document !== "undefined" &&
    document.referrer?.startsWith("android-app://")
  ) {
    return true;
  }
  return false;
}

export function isWebView(ua?: string): boolean {
  const userAgent =
    ua ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  if (!userAgent) return false;
  return /; wv\)|\bWebView\b|\bFBAN\b|\bFBAV\b|\bInstagram\b|\bLine\/\d/i.test(
    userAgent,
  );
}

export function isMobileDevice(): boolean {
  return isMobileViewport() || isMobileUserAgent();
}

export interface DesktopPopunderEligibilityOptions {
  pathname: string | null | undefined;
  hasAdFree?: boolean;
  enabled?: boolean;
}

export function isEligibleForDesktopPopunder(
  options: DesktopPopunderEligibilityOptions,
): boolean {
  if (options.enabled === false) return false;
  if (options.hasAdFree === true || isAdFreeCookiePresent()) return false;
  if (isAdsRouteSuppressed(options.pathname)) return false;
  if (isMobileViewport()) return false;
  if (isMobileUserAgent()) return false;
  if (isStandalonePwa()) return false;
  if (isWebView()) return false;
  return true;
}

export interface PrerollEligibilityOptions {
  pathname: string | null | undefined;
  hasAdFree?: boolean;
  enabled?: boolean;
  mobileEnabled?: boolean;
}

export function isEligibleForPreroll(
  options: PrerollEligibilityOptions,
): boolean {
  if (options.enabled === false) return false;
  if (isMobileDevice() && options.mobileEnabled === false) return false;
  if (options.hasAdFree === true || isAdFreeCookiePresent()) return false;
  if (isAdsRouteSuppressed(options.pathname)) return false;
  return true;
}

export interface MonetagEligibilityOptions {
  pathname: string | null | undefined;
  hasAdFree?: boolean;
  enabled?: boolean;
}

export function isEligibleForMonetag(
  options: MonetagEligibilityOptions,
): boolean {
  if (options.enabled !== true) return false;
  if (options.hasAdFree === true || isAdFreeCookiePresent()) return false;
  if (isAdsRouteSuppressed(options.pathname)) return false;
  return true;
}

function syncSingleDelegateChMeta(
  key: "magsrv" | "pemsrv",
  content: string,
  enabled: boolean,
): void {
  if (typeof document === "undefined" || !document.head) return;
  const selector = `meta[data-exoclick-ch="${key}"]`;
  const existing = document.head.querySelectorAll(selector);

  if (!enabled) {
    existing.forEach((node) => node.parentNode?.removeChild(node));
    return;
  }

  if (existing.length > 0) {
    // Keep exactly one instance with up-to-date attributes.
    for (let i = 1; i < existing.length; i += 1) {
      existing[i]?.parentNode?.removeChild(existing[i]);
    }
    const meta = existing[0] as HTMLMetaElement;
    if (meta.getAttribute("http-equiv") !== "Delegate-CH") {
      meta.setAttribute("http-equiv", "Delegate-CH");
    }
    if (meta.getAttribute("content") !== content) {
      meta.setAttribute("content", content);
    }
    return;
  }

  const meta = document.createElement("meta");
  meta.setAttribute("http-equiv", "Delegate-CH");
  meta.setAttribute("content", content);
  meta.setAttribute("data-exoclick-ch", key);
  document.head.appendChild(meta);
}

export function syncExoClickClientHints(options: {
  magsrv: boolean;
  pemsrv: boolean;
}): void {
  syncSingleDelegateChMeta(
    "magsrv",
    EXOCLICK_DELEGATE_CH_MAGSRV,
    options.magsrv,
  );
  syncSingleDelegateChMeta(
    "pemsrv",
    EXOCLICK_DELEGATE_CH_PEMSRV,
    options.pemsrv,
  );
}

const PUBLIC_SETTINGS_CACHE_TTL_MS = 60_000;

let cachedPublicSettings: PublicSettings | null = null;
let cachedPublicSettingsAt = 0;
let inflightPublicSettings: Promise<PublicSettings | null> | null = null;

export async function fetchPublicMonetizationSettings(): Promise<PublicSettings | null> {
  const now = Date.now();
  if (
    cachedPublicSettings &&
    now - cachedPublicSettingsAt < PUBLIC_SETTINGS_CACHE_TTL_MS
  ) {
    return cachedPublicSettings;
  }

  if (inflightPublicSettings) {
    return inflightPublicSettings;
  }

  inflightPublicSettings = api
    .getPublicSettings()
    .then((data) => {
      cachedPublicSettings = data;
      cachedPublicSettingsAt = Date.now();
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightPublicSettings = null;
    });

  return inflightPublicSettings;
}

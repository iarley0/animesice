import { SITE_URL } from "@/lib/site";
import { ADSENSE_CLIENT } from "@/lib/adsense";
import { escapeJsonLd } from "@/lib/url";
import { chunkRecoveryScript } from "@/lib/chunk-recovery-script";

const rawMonetagZone = (
  process.env.PUBLIC_MONETAG_ZONE ||
  process.env.NEXT_PUBLIC_MONETAG_ZONE ||
  "12367722"
).trim();
const MONETAG_ZONE = /^\d{1,16}$/.test(rawMonetagZone) ? rawMonetagZone : "12367722";
const rawPublicApiUrl = (
  process.env.PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "https://api.animesice.app/api"
)
  .trim()
  .replace(/\/+$/, "");
const PUBLIC_API_URL = rawPublicApiUrl.endsWith("/api")
  ? rawPublicApiUrl
  : `${rawPublicApiUrl}/api`;

// Gate do Monetag: o cookie `animesice_adfree=1` (não-httpOnly, emitido pelo
// backend) só suprime anúncios próprios no front — nunca autoriza nada nas
// APIs. Injeta o tag do Monetag após hidratação inicial/primeira navegação,
// mantendo zone 12367722 e cooldown equilibrado (120s) com fallback
// localStorage -> sessionStorage -> memória e leitura opcional de /api/settings/public.
const monetagBootstrapScript = `(() => {
  let zone = ${JSON.stringify(MONETAG_ZONE)};
  const apiUrl = ${JSON.stringify(PUBLIC_API_URL).replace(/</g, "\\u003c")};
  const cooldownKey = "animesice:monetag-last-injected";
  let cooldownMs = 120 * 1000;
  let delayMs = 1200;
  let enabledInStandalone = true;
  try {
    const adFree = document.cookie
      .split(";")
      .some((cookie) => cookie.trim() === "animesice_adfree=1");
    if (adFree) return;
  } catch {
    console.error("Monetag: falha ao ler o cookie animesice_adfree.");
  }
  const getStores = () => {
    const stores = [];
    try {
      if (typeof localStorage !== "undefined" && localStorage) stores.push(localStorage);
    } catch {}
    try {
      if (typeof sessionStorage !== "undefined" && sessionStorage) stores.push(sessionStorage);
    } catch {}
    return stores;
  };
  const readCooldown = () => {
    const now = Date.now();
    let newest = null;
    let malformed = null;
    for (const store of getStores()) {
      try {
        const raw = store.getItem(cooldownKey);
        if (raw === null) continue;
        const last = Number(raw);
        if (!Number.isFinite(last) || last <= 0 || last > now) {
          if (!malformed) malformed = { store, raw };
          continue;
        }
        if (!newest || last > newest.last) {
          newest = { store, raw, last };
        }
      } catch {}
    }
    return newest || malformed;
  };
  const writeCooldown = (value) => {
    const serialized = String(value);
    for (const store of getStores()) {
      try {
        store.setItem(cooldownKey, serialized);
        return true;
      } catch {}
    }
    return false;
  };
  const canInject = () => {
    if (window.__ANIMESICE_MONETAG_LOADED__) return false;
    const entry = readCooldown();
    if (entry) {
      const last = Number(entry.raw);
      const now = Date.now();
      if (!Number.isFinite(last) || last <= 0 || last > now) {
        try {
          entry.store.setItem(cooldownKey, String(now));
        } catch {
          writeCooldown(now);
        }
        return false;
      }
      if (now - last < cooldownMs) return false;
    }
    return true;
  };
  const isStandalone = () => {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
    } catch {}
    if (typeof navigator !== "undefined" && navigator && navigator.standalone === true) return true;
    if (typeof document !== "undefined" && document.referrer && document.referrer.indexOf("android-app://") === 0) return true;
    return false;
  };
  let waitingForVisible = false;
  const inject = () => {
    if (!enabledInStandalone && isStandalone()) return;
    if (document.visibilityState === "hidden") {
      if (!waitingForVisible && document.addEventListener) {
        waitingForVisible = true;
        const onVisible = () => {
          if (document.visibilityState === "hidden") return;
          waitingForVisible = false;
          if (document.removeEventListener) {
            document.removeEventListener("visibilitychange", onVisible);
          }
          inject();
        };
        document.addEventListener("visibilitychange", onVisible);
      }
      return;
    }
    if (!canInject()) return;
    if (document.getElementById("monetag-loader")) return;
    window.__ANIMESICE_MONETAG_LOADED__ = true;
    writeCooldown(Date.now());
    const script = document.createElement("script");
    script.id = "monetag-loader";
    script.src = "https://al5sm.com/tag.min.js";
    script.dataset.zone = zone;
    script.async = true;
    (document.head || document.documentElement).appendChild(script);
  };
  const schedule = () => {
    const scheduledAt = Date.now();
    const runInject = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(inject, { timeout: 2500 });
      } else {
        inject();
      }
    };
    const start = () => {
      const remaining = Math.max(0, delayMs - (Date.now() - scheduledAt));
      if (remaining > 0) {
        window.setTimeout(runInject, remaining);
      } else {
        runInject();
      }
    };
    if (typeof fetch !== "function") {
      start();
      return;
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 1500) : null;
    fetch(apiUrl + "/settings/public", controller ? { signal: controller.signal } : undefined)
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (!data || typeof data !== "object") return;
        if (typeof data.monetagZone === "string" && /^\\d{1,16}$/.test(data.monetagZone.trim())) {
          zone = data.monetagZone.trim();
        }
        if (typeof data.monetagCooldownSeconds === "number" && Number.isFinite(data.monetagCooldownSeconds)) {
          cooldownMs = Math.min(3600, Math.max(0, data.monetagCooldownSeconds)) * 1000;
        }
        if (typeof data.monetagDelayMs === "number" && Number.isFinite(data.monetagDelayMs)) {
          delayMs = Math.min(10000, Math.max(0, data.monetagDelayMs));
        }
        if (typeof data.monetagEnabledInStandalone === "boolean") {
          enabledInStandalone = data.monetagEnabledInStandalone;
        }
      })
      .catch(() => {})
      .finally(() => {
        if (timer !== null && typeof window.clearTimeout === "function") window.clearTimeout(timer);
        start();
      });
  };
  if (document.readyState === "complete") {
    schedule();
  } else {
    window.addEventListener("load", schedule, { once: true });
  }
})();`;

const introBootstrapScript = `(() => {
  const key = "animesice:splash-seen";
  let seen = false;
  try { seen = sessionStorage.getItem(key) === "1"; } catch {}

  if (window.location.pathname === "/") {
    try { sessionStorage.setItem(key, "1"); } catch {}
    return;
  }
  if (seen) return;

  try { sessionStorage.setItem(key, "1"); } catch {}
  document.documentElement.dataset.introPending = "true";
  window.setTimeout(() => {
    document.documentElement.removeAttribute("data-intro-pending");
  }, 15000);
})();`;

export default function Head() {
  return (
    <>
      <meta name="theme-color" content="#080C12" />
      <meta name="keywords" content="assistir animes, animes online, animes legendados, animes dublados, anime HD, catálogo de animes" />
      <meta name="author" content="AnimesIce" />
      <meta name="creator" content="AnimesIce" />
      <meta name="publisher" content="AnimesIce" />
      <meta name="format-detection" content="telephone=no, address=no, email=no" />
      <meta name="google-adsense-account" content={ADSENSE_CLIENT} />
      <meta name="6a97888e-site-verification" content="c9e9464b96863c77d9b0b3bac54b3c9c" />
      <link rel="icon" href="/icons/favicon.ico" sizes="any" />
      <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" />
      <link rel="icon" href="/icons/favicon-96x96.png" sizes="96x96" type="image/png" />
      <link rel="icon" href="/icons/favicon.png" sizes="32x32" type="image/png" />
      <link rel="apple-touch-icon" href="/icons/favicon.png" sizes="180x180" />
      <link rel="shortcut icon" href="/icons/favicon.ico" />
      <link rel="manifest" href="/icons/site.webmanifest" />
      <link rel="alternate" type="application/rss+xml" title="AnimesIce Blog" href="/blog/rss" />
      {["barlow-condensed-600", "barlow-condensed-700", "ibm-plex-sans", "ibm-plex-mono"].map((name) => (
        <link key={name} rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={`/fonts/${name}-latin.woff2`} />
      ))}
      <script id="intro-bootstrap" dangerouslySetInnerHTML={{ __html: introBootstrapScript }} />
      <script id="monetag-bootstrap" dangerouslySetInnerHTML={{ __html: monetagBootstrapScript }} />
      <script id="chunk-recovery" dangerouslySetInnerHTML={{ __html: chunkRecoveryScript }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: escapeJsonLd({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                url: SITE_URL,
                name: "AnimesIce",
                description:
                  "Descubra animes, acompanhe episódios, colecione cartas e compartilhe sua paixão.",
                inLanguage: "pt-BR",
                publisher: { "@id": `${SITE_URL}/#organization` },
                potentialAction: {
                  "@type": "SearchAction",
                  target: {
                    "@type": "EntryPoint",
                    urlTemplate: `${SITE_URL}/buscar?q={search_term_string}`,
                  },
                  "query-input": "required name=search_term_string",
                },
              },
              {
                "@type": "Organization",
                "@id": `${SITE_URL}/#organization`,
                url: SITE_URL,
                name: "AnimesIce",
                logo: {
                  "@type": "ImageObject",
                  url: `${SITE_URL}/icons/favicon-96x96.png`,
                },
              },
            ],
          }),
        }}
      />
    </>
  );
}

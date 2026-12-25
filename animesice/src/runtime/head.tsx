import { SITE_URL } from "@/lib/site";
import { ADSENSE_CLIENT } from "@/lib/adsense";
import { escapeJsonLd } from "@/lib/url";
import { chunkRecoveryScript } from "@/lib/chunk-recovery-script";

const rawMonetagZone =
  process.env.PUBLIC_MONETAG_ZONE ||
  process.env.NEXT_PUBLIC_MONETAG_ZONE ||
  "12367722";
const MONETAG_ZONE = /^\d+$/.test(rawMonetagZone) ? rawMonetagZone : "12367722";

// Gate do Monetag: o cookie `animesice_adfree=1` (não-httpOnly, emitido pelo
// backend) só suprime anúncios próprios no front — nunca autoriza nada nas
// APIs. Injeta o tag do Monetag após hidratação inicial/primeira navegação,
// mantendo zone 12367722 e cooldown equilibrado com fallback em memória.
const monetagBootstrapScript = `(() => {
  const zone = ${JSON.stringify(MONETAG_ZONE)};
  const cooldownKey = "animesice:monetag-last-injected";
  const cooldownMs = 10 * 60 * 1000;
  try {
    const adFree = document.cookie
      .split(";")
      .some((cookie) => cookie.trim() === "animesice_adfree=1");
    if (adFree) return;
  } catch {
    console.error("Monetag: falha ao ler o cookie animesice_adfree.");
  }
  const canInject = () => {
    if (window.__ANIMESICE_MONETAG_LOADED__) return false;
    try {
      const raw = localStorage.getItem(cooldownKey);
      if (raw !== null) {
        const last = Number(raw);
        const now = Date.now();
        if (!Number.isFinite(last) || last <= 0 || last > now) {
          localStorage.setItem(cooldownKey, String(now));
          return false;
        }
        if (now - last < cooldownMs) return false;
      }
    } catch {
      // Storage indisponível: usa guarda em memória acima como fallback.
    }
    return true;
  };
  const inject = () => {
    if (!canInject()) return;
    if (document.getElementById("monetag-loader")) return;
    window.__ANIMESICE_MONETAG_LOADED__ = true;
    try {
      localStorage.setItem(cooldownKey, String(Date.now()));
    } catch {}
    const script = document.createElement("script");
    script.id = "monetag-loader";
    script.src = "https://al5sm.com/tag.min.js";
    script.dataset.zone = zone;
    script.async = true;
    (document.head || document.documentElement).appendChild(script);
  };
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(inject, { timeout: 2500 });
    } else {
      window.setTimeout(inject, 1200);
    }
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

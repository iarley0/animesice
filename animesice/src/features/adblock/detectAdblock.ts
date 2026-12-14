import { ADSENSE_CLIENT, ADSENSE_SLOT } from "@/lib/adsense";

const CRAWLER_UA_RE =
  /Googlebot|Bingbot|DuckDuckBot|Baiduspider|YandexBot|facebookexternalhit|Twitterbot|Slackbot|Discordbot/i;

function checkDomBait(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || !document.body) {
      resolve(false);
      return;
    }

    const bait = document.createElement("div");
    bait.setAttribute("aria-hidden", "true");
    bait.className = "adsbox pub_300x250 pub_300x250m ad-banner adsbygoogle";
    bait.style.position = "fixed";
    bait.style.left = "-9999px";
    bait.style.top = "-9999px";
    bait.style.width = "10px";
    bait.style.height = "10px";
    bait.style.pointerEvents = "none";
    bait.textContent = "\u00a0";
    document.body.appendChild(bait);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        const style = window.getComputedStyle(bait);
        const rect = bait.getBoundingClientRect();
        const collapsed =
          bait.offsetHeight === 0 ||
          rect.height === 0 ||
          style.display === "none" ||
          style.visibility === "hidden" ||
          style.opacity === "0";
        resolve(collapsed);
      } catch {
        resolve(false);
      } finally {
        bait.remove();
      }
    };

    requestAnimationFrame(() => {
      window.setTimeout(finish, 60);
    });
  });
}

async function checkScriptProbe(): Promise<boolean> {
  if (typeof fetch !== "function") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return false;
  }
  try {
    await fetch(
      `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`,
      {
        method: "HEAD",
        mode: "no-cors",
        cache: "no-store",
        signal: AbortSignal.timeout(3500),
      },
    );
    return false;
  } catch (error) {
    return error instanceof TypeError;
  }
}

export async function detectAdblock(): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (!ADSENSE_SLOT) {
    return false;
  }
  if (
    typeof navigator !== "undefined" &&
    CRAWLER_UA_RE.test(navigator.userAgent)
  ) {
    return false;
  }

  const [baitBlocked, scriptBlocked] = await Promise.all([
    checkDomBait(),
    checkScriptProbe(),
  ]);

  const adsLoaded = Boolean(
    (window as Window & { adsbygoogle?: { loaded?: boolean } }).adsbygoogle
      ?.loaded,
  );

  return (baitBlocked && scriptBlocked) || (baitBlocked && !adsLoaded);
}

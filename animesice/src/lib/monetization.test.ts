import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ADFREE_COOKIE_NAME,
  isEligibleForDesktopPopunder,
  isEligibleForMonetag,
  isEligibleForPreroll,
} from "./monetization.ts";
import {
  PREROLL_LAST_AT_KEY,
  isAllowedVastUrl,
  isIframeSource,
  isPrerollCooldownActive,
  parseSkipOffsetSec,
  selectBestMediaFile,
  type VastMediaFile,
} from "./vast-preroll.ts";

const DESKTOP_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const WEBVIEW_UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36";
const DESKTOP_WEBVIEW_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) WebView Chrome/126.0.0.0 Safari/537.36";

interface BrowserEnvOptions {
  ua?: string;
  cookie?: string;
  referrer?: string;
  standaloneNav?: boolean;
  mediaMatches?: Record<string, boolean>;
  storage?: Map<string, string>;
}

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function restoreDescriptor(
  key: "window" | "document" | "navigator",
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor) {
    Object.defineProperty(globalThis, key, descriptor);
  } else {
    delete (globalThis as Record<string, unknown>)[key];
  }
}

function mockBrowserEnv(options: BrowserEnvOptions = {}) {
  const storage = options.storage ?? new Map<string, string>();
  const mediaMatches = options.mediaMatches ?? {};

  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, String(value));
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
    clear: () => {
      storage.clear();
    },
  };

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      matchMedia: (query: string) => ({
        matches: Boolean(mediaMatches[query]),
        media: query,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
      localStorage,
    },
  });

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: {
      cookie: options.cookie ?? "",
      referrer: options.referrer ?? "",
    },
  });

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: {
      userAgent: options.ua ?? DESKTOP_UA,
      standalone: options.standaloneNav ?? false,
    },
  });

  return { storage };
}

afterEach(() => {
  restoreDescriptor("window", originalWindow);
  restoreDescriptor("document", originalDocument);
  restoreDescriptor("navigator", originalNavigator);
});

describe("isEligibleForDesktopPopunder", () => {
  it("returns true for desktop on eligible routes", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(
      isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1", enabled: true }),
      true,
    );
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/" }), true);
  });

  it("returns false when disabled via settings", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(
      isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1", enabled: false }),
      false,
    );
  });

  it("returns false for mobile user agents", () => {
    mockBrowserEnv({ ua: MOBILE_UA });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);
  });

  it("returns false when viewport is <= 1024px", () => {
    mockBrowserEnv({
      ua: DESKTOP_UA,
      mediaMatches: { "(max-width: 1024px)": true },
    });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);
  });

  it("returns false when pointer is coarse", () => {
    mockBrowserEnv({
      ua: DESKTOP_UA,
      mediaMatches: { "(pointer: coarse)": true },
    });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);
  });

  it("returns false in PWA standalone mode", () => {
    mockBrowserEnv({
      ua: DESKTOP_UA,
      mediaMatches: { "(display-mode: standalone)": true },
    });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);

    mockBrowserEnv({ ua: DESKTOP_UA, standaloneNav: true });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);

    mockBrowserEnv({
      ua: DESKTOP_UA,
      referrer: "android-app://app.animesice.pwa/",
    });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);
  });

  it("returns false inside WebViews", () => {
    mockBrowserEnv({ ua: DESKTOP_WEBVIEW_UA });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);

    mockBrowserEnv({ ua: WEBVIEW_UA });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);
  });

  it("returns false when ad-free cookie is present or hasAdFree is true", () => {
    mockBrowserEnv({
      ua: DESKTOP_UA,
      cookie: `foo=bar; ${ADFREE_COOKIE_NAME}=1; baz=qux`,
    });
    assert.equal(isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1" }), false);

    mockBrowserEnv({ ua: DESKTOP_UA, cookie: "" });
    assert.equal(
      isEligibleForDesktopPopunder({ pathname: "/animes/naruto/1", hasAdFree: true }),
      false,
    );
  });

  it("returns false on suppressed routes (/admin*, auth, /room*, /sala*)", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    const blockedRoutes = [
      "/admin",
      "/admin/afiliados",
      "/entrar",
      "/login",
      "/cadastro",
      "/registrar",
      "/esqueci-senha",
      "/recuperar-senha",
      "/redefinir-senha",
      "/verificar-email",
      "/room/abc",
      "/sala/xyz",
    ];
    for (const pathname of blockedRoutes) {
      assert.equal(isEligibleForDesktopPopunder({ pathname }), false);
    }
  });
});

describe("isEligibleForPreroll", () => {
  it("returns true on desktop and mobile when enabled", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(
      isEligibleForPreroll({
        pathname: "/animes/naruto/1",
        enabled: true,
        mobileEnabled: true,
      }),
      true,
    );

    mockBrowserEnv({ ua: MOBILE_UA });
    assert.equal(
      isEligibleForPreroll({
        pathname: "/animes/naruto/1",
        enabled: true,
        mobileEnabled: true,
      }),
      true,
    );
  });

  it("returns false when enabled is false", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(
      isEligibleForPreroll({ pathname: "/animes/naruto/1", enabled: false }),
      false,
    );
  });

  it("returns false on mobile when mobileEnabled is false", () => {
    mockBrowserEnv({ ua: MOBILE_UA });
    assert.equal(
      isEligibleForPreroll({
        pathname: "/animes/naruto/1",
        enabled: true,
        mobileEnabled: false,
      }),
      false,
    );

    mockBrowserEnv({
      ua: DESKTOP_UA,
      mediaMatches: { "(max-width: 1024px)": true },
    });
    assert.equal(
      isEligibleForPreroll({
        pathname: "/animes/naruto/1",
        enabled: true,
        mobileEnabled: false,
      }),
      false,
    );
  });

  it("returns false when ad-free cookie is present or on suppressed routes", () => {
    mockBrowserEnv({ ua: DESKTOP_UA, cookie: `${ADFREE_COOKIE_NAME}=1` });
    assert.equal(isEligibleForPreroll({ pathname: "/animes/naruto/1" }), false);

    mockBrowserEnv({ ua: DESKTOP_UA });
    for (const pathname of [
      "/admin",
      "/admin/configuracoes",
      "/entrar",
      "/cadastro",
      "/room/123",
      "/sala/123",
    ]) {
      assert.equal(isEligibleForPreroll({ pathname }), false);
    }
  });
});

describe("parseSkipOffsetSec", () => {
  it("parses numeric, plain string, HH:MM:SS, MM:SS and percentage offsets", () => {
    assert.equal(parseSkipOffsetSec(5, 30), 5);
    assert.equal(parseSkipOffsetSec(0, 30), 0);
    assert.equal(parseSkipOffsetSec("7", 30), 7);
    assert.equal(parseSkipOffsetSec("00:00:05", 30), 5);
    assert.equal(parseSkipOffsetSec("01:15", 120), 75);
    assert.equal(parseSkipOffsetSec("25%", 20), 5);
  });

  it("returns null for invalid inputs", () => {
    assert.equal(parseSkipOffsetSec(null, 30), null);
    assert.equal(parseSkipOffsetSec(undefined, 30), null);
    assert.equal(parseSkipOffsetSec("", 30), null);
    assert.equal(parseSkipOffsetSec(-3, 30), null);
    assert.equal(parseSkipOffsetSec("50%", 0), null);
    assert.equal(parseSkipOffsetSec("invalid", 30), null);
  });
});

describe("selectBestMediaFile", () => {
  const files: VastMediaFile[] = [
    { fileURL: "https://cdn.example/ad-1080-high.mp4", mimeType: "video/mp4", height: 1080, bitrate: 2500 },
    { fileURL: "https://cdn.example/ad-720-low.mp4", mimeType: "video/mp4", height: 720, bitrate: 800 },
    { fileURL: "https://cdn.example/ad-360-tiny.mp4", mimeType: "video/mp4", height: 360, bitrate: 300 },
    { fileURL: "https://cdn.example/ad-720.webm", mimeType: "video/webm", height: 720, bitrate: 600 },
  ];

  it("prefers mp4 >= 720p with lowest bitrate on desktop", () => {
    assert.equal(
      selectBestMediaFile(files, false)?.fileURL,
      "https://cdn.example/ad-720-low.mp4",
    );
  });

  it("prefers mp4 <= 720p with lowest bitrate on mobile", () => {
    assert.equal(
      selectBestMediaFile(files, true)?.fileURL,
      "https://cdn.example/ad-360-tiny.mp4",
    );
  });

  it("falls back to webm when no mp4 is available", () => {
    const webmOnly = files.filter((f) => f.mimeType === "video/webm");
    assert.equal(
      selectBestMediaFile(webmOnly, false)?.fileURL,
      "https://cdn.example/ad-720.webm",
    );
  });

  it("returns null when no usable mp4/webm exists", () => {
    assert.equal(selectBestMediaFile([], false), null);
    assert.equal(
      selectBestMediaFile([{ fileURL: "https://cdn.example/ad.flv", mimeType: "video/x-flv" }], false),
      null,
    );
  });
});

describe("isAllowedVastUrl", () => {
  it("allows https URLs and local http URLs", () => {
    assert.equal(isAllowedVastUrl("https://s.magsrv.com/v1/vast.php?idz=6157422"), true);
    assert.equal(isAllowedVastUrl("http://localhost:3001/vast.php"), true);
    assert.equal(isAllowedVastUrl("http://127.0.0.1:3001/vast.php"), true);
  });

  it("rejects non-local http, javascript, empty and invalid URLs", () => {
    assert.equal(isAllowedVastUrl("http://example.com/vast.xml"), false);
    assert.equal(isAllowedVastUrl("javascript:alert(1)"), false);
    assert.equal(isAllowedVastUrl(""), false);
    assert.equal(isAllowedVastUrl(null), false);
    assert.equal(isAllowedVastUrl("not-a-url"), false);
  });
});

describe("isIframeSource", () => {
  it("detects proxy embeds and YouTube URLs as iframe sources", () => {
    assert.equal(isIframeSource({ src: "", embedUrl: "/api/embed/proxy?url=abc" }), true);
    assert.equal(isIframeSource({ src: "https://www.youtube.com/embed/dQw4w9WgXcQ", embedUrl: null }), true);
    assert.equal(isIframeSource({ src: "https://youtu.be/dQw4w9WgXcQ", embedUrl: null }), false);
  });

  it("returns false for direct mp4/hls sources and null", () => {
    assert.equal(isIframeSource({ src: "/icons/crystal_animation_h264.mp4", embedUrl: null }), false);
    assert.equal(isIframeSource({ src: "https://video.example/ep.m3u8", embedUrl: null }), false);
    assert.equal(isIframeSource(null), false);
  });
});

describe("isPrerollCooldownActive", () => {
  it("returns false when no previous impression exists", () => {
    mockBrowserEnv();
    assert.equal(isPrerollCooldownActive(30), false);
  });

  it("returns true within cooldown window and false after it expires", () => {
    const storage = new Map<string, string>();
    mockBrowserEnv({ storage });

    storage.set(PREROLL_LAST_AT_KEY, String(Date.now() - 5 * 60_000));
    assert.equal(isPrerollCooldownActive(30), true);

    storage.set(PREROLL_LAST_AT_KEY, String(Date.now() - 31 * 60_000));
    assert.equal(isPrerollCooldownActive(30), false);
  });

  it("returns false when cooldownMin is <= 0", () => {
    const storage = new Map<string, string>();
    mockBrowserEnv({ storage });
    storage.set(PREROLL_LAST_AT_KEY, String(Date.now()));
    assert.equal(isPrerollCooldownActive(0), false);
  });
});

describe("isEligibleForMonetag", () => {
  it("returns true only when monetagEnabled is explicitly true on eligible routes", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(isEligibleForMonetag({ pathname: "/inicio", enabled: true }), true);
    assert.equal(isEligibleForMonetag({ pathname: "/inicio", enabled: false }), false);
    assert.equal(isEligibleForMonetag({ pathname: "/inicio" }), false);
  });

  it("returns false for ad-free users and suppressed routes", () => {
    mockBrowserEnv({ ua: DESKTOP_UA });
    assert.equal(
      isEligibleForMonetag({
        pathname: "/inicio",
        enabled: true,
        hasAdFree: true,
      }),
      false,
    );

    mockBrowserEnv({ ua: DESKTOP_UA, cookie: `${ADFREE_COOKIE_NAME}=1` });
    assert.equal(isEligibleForMonetag({ pathname: "/inicio", enabled: true }), false);

    mockBrowserEnv({ ua: DESKTOP_UA });
    for (const pathname of [
      "/admin",
      "/admin/config",
      "/entrar",
      "/room/abc",
      "/sala/xyz",
    ]) {
      assert.equal(isEligibleForMonetag({ pathname, enabled: true }), false);
    }
  });
});

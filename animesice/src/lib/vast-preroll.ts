import { VASTClient, VASTTracker } from "@dailymotion/vast-client";
import { isProxyEmbed, type PublicSettings, type StreamSource } from "@/lib/api";
import { isEligibleForPreroll } from "@/lib/monetization";

export const PREROLL_LAST_AT_KEY = "animesice_preroll_last_at";
export const DEFAULT_VAST_URL = "https://s.magsrv.com/v1/vast.php?idz=6157422";
export const DEFAULT_SKIP_AFTER_SEC = 5;
export const DEFAULT_TIMEOUT_MS = 2500;
export const DEFAULT_COOLDOWN_MIN = 30;

export interface VastMediaFile {
  fileURL?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  bitrate?: number | null;
}

export interface ShouldRunPrerollOptions {
  pathname: string | null | undefined;
  hasAdFree?: boolean;
  settings?: Partial<PublicSettings> | null;
}

export interface FetchVastPrerollOptions {
  vastUrl: string;
  timeoutMs?: number;
  skipAfterSec?: number;
  isMobile: boolean;
  signal?: AbortSignal;
}

export interface ResolvedVastPreroll {
  mediaUrl: string;
  clickThroughUrl: string | null;
  tracker: VASTTracker;
  durationSec: number;
  skipAfterSec: number;
  mimeType: string;
}

interface RawUrlTemplate {
  url?: string | null;
}

interface RawVastCreative {
  type?: string;
  duration?: number;
  skipDelay?: number | string | null;
  mediaFiles?: VastMediaFile[];
  videoClickThroughURLTemplate?: string | RawUrlTemplate | null;
}

interface RawVastAd {
  creatives?: RawVastCreative[];
}

interface RawVastResponse {
  ads?: RawVastAd[];
}

export function getLastPrerollAt(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PREROLL_LAST_AT_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function setLastPrerollAt(timestamp = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return;
    window.localStorage.setItem(PREROLL_LAST_AT_KEY, String(Math.floor(timestamp)));
  } catch {
    // Ignora falhas de storage (SSR / modo privado / quota).
  }
}

export function isPrerollCooldownActive(
  cooldownMin = DEFAULT_COOLDOWN_MIN,
): boolean {
  if (!Number.isFinite(cooldownMin) || cooldownMin <= 0) return false;
  const lastAt = getLastPrerollAt();
  if (lastAt === null) return false;
  return Date.now() - lastAt < cooldownMin * 60_000;
}

export function isAllowedVastUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function shouldRunPreroll(options: ShouldRunPrerollOptions): boolean {
  const { pathname, hasAdFree, settings } = options;
  if (
    !isEligibleForPreroll({
      pathname,
      hasAdFree,
      enabled: settings?.exoclickPrerollEnabled,
      mobileEnabled: settings?.exoclickPrerollMobileEnabled,
    })
  ) {
    return false;
  }

  const cooldownMin =
    typeof settings?.exoclickPrerollCooldownMin === "number"
      ? settings.exoclickPrerollCooldownMin
      : DEFAULT_COOLDOWN_MIN;
  if (isPrerollCooldownActive(cooldownMin)) {
    return false;
  }

  const vastUrl = settings?.exoclickPrerollVastUrl || DEFAULT_VAST_URL;
  if (!isAllowedVastUrl(vastUrl)) {
    return false;
  }

  return true;
}

function getMimeType(file: VastMediaFile): string {
  return (file.mimeType ?? "").trim().toLowerCase();
}

function getHeight(file: VastMediaFile): number {
  return typeof file.height === "number" && Number.isFinite(file.height)
    ? file.height
    : 0;
}

function getBitrate(file: VastMediaFile): number {
  return typeof file.bitrate === "number" &&
    Number.isFinite(file.bitrate) &&
    file.bitrate > 0
    ? file.bitrate
    : Number.POSITIVE_INFINITY;
}

function compareByBitrateAsc(a: VastMediaFile, b: VastMediaFile): number {
  const diff = getBitrate(a) - getBitrate(b);
  if (diff !== 0) return diff;
  return getHeight(b) - getHeight(a);
}

export function selectBestMediaFile(
  mediaFiles: VastMediaFile[],
  isMobile: boolean,
): VastMediaFile | null {
  if (!Array.isArray(mediaFiles) || mediaFiles.length === 0) return null;

  const usable = mediaFiles.filter(
    (file) => typeof file?.fileURL === "string" && file.fileURL.trim().length > 0,
  );
  if (usable.length === 0) return null;

  const mp4Files = usable.filter((file) => getMimeType(file) === "video/mp4");
  const webmFiles = usable.filter((file) => getMimeType(file) === "video/webm");
  const candidates = mp4Files.length > 0 ? mp4Files : webmFiles;
  if (candidates.length === 0) return null;

  if (isMobile) {
    const mobilePreferred = candidates.filter((file) => {
      const h = getHeight(file);
      return h > 0 && h <= 720;
    });
    if (mobilePreferred.length > 0) {
      return [...mobilePreferred].sort(compareByBitrateAsc)[0] ?? null;
    }
    return [...candidates].sort(compareByBitrateAsc)[0] ?? null;
  }

  const hdFiles = candidates.filter((file) => getHeight(file) >= 720);
  if (hdFiles.length > 0) {
    return [...hdFiles].sort(compareByBitrateAsc)[0] ?? null;
  }

  const sdFiles = candidates.filter((file) => {
    const h = getHeight(file);
    return h > 0 && h <= 720;
  });
  if (sdFiles.length > 0) {
    return (
      [...sdFiles].sort((a, b) => {
        const heightDiff = getHeight(b) - getHeight(a);
        if (heightDiff !== 0) return heightDiff;
        return compareByBitrateAsc(a, b);
      })[0] ?? null
    );
  }

  return [...candidates].sort(compareByBitrateAsc)[0] ?? null;
}

export function parseSkipOffsetSec(
  rawSkipOffset: number | string | null | undefined,
  durationSec: number,
): number | null {
  if (typeof rawSkipOffset === "number") {
    return Number.isFinite(rawSkipOffset) && rawSkipOffset >= 0
      ? rawSkipOffset
      : null;
  }

  if (typeof rawSkipOffset !== "string") return null;
  const trimmed = rawSkipOffset.trim();
  if (!trimmed) return null;

  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1).trim());
    if (!Number.isFinite(pct) || pct < 0 || !Number.isFinite(durationSec) || durationSec <= 0) {
      return null;
    }
    return (pct / 100) * durationSec;
  }

  const timeParts = trimmed.split(":");
  if (timeParts.length === 2 || timeParts.length === 3) {
    const nums = timeParts.map((part) => Number(part));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (nums.length === 3) {
      return nums[0]! * 3600 + nums[1]! * 60 + nums[2]!;
    }
    return nums[0]! * 60 + nums[1]!;
  }

  const plainSeconds = Number(trimmed);
  return Number.isFinite(plainSeconds) && plainSeconds >= 0
    ? plainSeconds
    : null;
}

function readUrlTemplate(
  value: string | RawUrlTemplate | null | undefined,
): string | null {
  if (typeof value === "string") {
    return value.trim() || null;
  }
  if (value && typeof value === "object" && typeof value.url === "string") {
    return value.url.trim() || null;
  }
  return null;
}

export async function fetchVastPreroll(
  options: FetchVastPrerollOptions,
): Promise<ResolvedVastPreroll | null> {
  const {
    vastUrl,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAfterSec = DEFAULT_SKIP_AFTER_SEC,
    isMobile,
    signal,
  } = options;

  if (!isAllowedVastUrl(vastUrl) || signal?.aborted) {
    return null;
  }

  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller.abort();
  };
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  const abortPromise = new Promise<null>((resolve) => {
    controller.signal.addEventListener("abort", () => resolve(null), {
      once: true,
    });
  });

  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  try {
    const client = new VASTClient();
    const requestPromise = client.get(vastUrl, {
      resolveAll: true,
      timeout: timeoutMs,
    }) as Promise<RawVastResponse>;

    const response = await Promise.race([requestPromise, abortPromise]);
    if (!response || timedOut || controller.signal.aborted || signal?.aborted) {
      return null;
    }

    const ads = response.ads ?? [];
    for (const ad of ads) {
      const creatives = ad.creatives ?? [];
      for (const creative of creatives) {
        if (creative.type && creative.type !== "linear") continue;
        const selected = selectBestMediaFile(creative.mediaFiles ?? [], isMobile);
        if (!selected?.fileURL) continue;

        const durationSec =
          typeof creative.duration === "number" &&
          Number.isFinite(creative.duration) &&
          creative.duration > 0
            ? creative.duration
            : 0;

        const parsedSkipOffset = parseSkipOffsetSec(
          creative.skipDelay,
          durationSec,
        );
        const effectiveSkipAfterSec = Math.max(
          0,
          Math.min(skipAfterSec, parsedSkipOffset ?? skipAfterSec),
        );

        const tracker = new VASTTracker(
          client,
          ad as ConstructorParameters<typeof VASTTracker>[1],
          creative as ConstructorParameters<typeof VASTTracker>[2],
        );

        const clickThroughUrl =
          readUrlTemplate(creative.videoClickThroughURLTemplate) ??
          readUrlTemplate(
            tracker.clickThroughURLTemplate as string | RawUrlTemplate | null | undefined,
          );

        return {
          mediaUrl: selected.fileURL.trim(),
          clickThroughUrl,
          tracker,
          durationSec,
          skipAfterSec: effectiveSkipAfterSec,
          mimeType: getMimeType(selected) || "video/mp4",
        };
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

export function addPreconnectHint(origin: string): void {
  if (typeof document === "undefined" || !document.head || !origin) return;
  try {
    const parsed = new URL(origin, window.location.origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
    const normalized = parsed.origin;
    const existing = document.head.querySelector(
      `link[rel="preconnect"][data-preroll-preconnect="1"][href="${normalized}"]`,
    );
    if (existing) return;

    const link = document.createElement("link");
    link.rel = "preconnect";
    link.href = normalized;
    link.setAttribute("data-preroll-preconnect", "1");
    document.head.appendChild(link);
  } catch {
    // Ignora origem inválida.
  }
}

function isYouTubeEmbedUrl(url: string): boolean {
  return /youtube(?:-nocookie)?\.com\/(?:embed|watch|shorts)\//i.test(url);
}

export function isIframeSource(
  source: Pick<StreamSource, "src" | "embedUrl"> | null | undefined,
): boolean {
  if (!source) return false;
  if (source.embedUrl && isProxyEmbed(source.embedUrl)) return true;
  if (source.src && isYouTubeEmbedUrl(source.src)) return true;
  return false;
}

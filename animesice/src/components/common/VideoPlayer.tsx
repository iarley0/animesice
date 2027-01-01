"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/runtime/link";
import { useRouter } from "@/runtime/navigation";
import type Hls from "hls.js";
import { safeImageSrc } from "@/lib/url";
import { api, isProxyEmbed, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { upsertLocalWatchHistory } from "@/lib/local-watch-history";
import {
  findActiveSkipSegment,
  normalizeSkipSegments,
  skipSegmentLabel,
  skipTargetTime,
  type SkipSegment,
} from "@/lib/skip-times";

interface VideoPlayerProps {
  /** URL da mídia. Já vem envolvida pelo proxy de mídia backend
   *  (/embed/media?url=...) p/ contornar anti-hotlinking + IP-vínculo. */
  src: string;
  posterUrl?: string;
  /** URL de iframe interno (proxy). Se presente e interna, renderiza iframe.
   *  Embed externo direto NÃO é mais suportado (anúncios + XFO). */
  embedUrl?: string | null;
  /** Para rastreamento de progresso */
  animeSlug?: string;
  episodeNumber?: number;
  malId?: number | null;
  anilistId?: number | null;
  nextEpisode?: number | null;
  /** Título para acessibilidade do iframe */
  animeTitle?: string;
  /** Capa do anime para histórico local de visitantes sem conta */
  animeCoverImage?: string | null;
  /** Lê a posição a retomar quando a fonte carrega. */
  getStartAt?: () => number;
  /** Disparado apenas para erro fatal do elemento de vídeo. */
  /** Quando true, mantém o player mutado e pausado para pré-carregar buffer
   *  por trás do pre-roll, iniciando reprodução com áudio ao liberar. */
  preloadOnly?: boolean;
  onPlaybackError?: (currentTime: number) => void;
  onTimeUpdate?: (currentTime: number) => void;
  onEpisodeCompleted?: (episodeNumber: number) => void;
}

/** Embed do YouTube (youtube-nocookie.com/embed/<id>): fonte sem .mp4
 *  server-side (YouTube bloqueia IPs datacenter). Reproduz via iframe no
 *  browser do usuário — mesmo mecanismo que a fonte (meusanimes) usa. */
export function isYouTubeEmbed(url: string): boolean {
  return /youtube(?:-nocookie)?\.com\/(?:embed|watch|shorts)\//i.test(url);
}

/**
 * Detecta player Blogger (blogger.com/video.g?token=...).
 * Quando o backend não consegue resolver o token para .mp4 via Chromium,
 * devolve o token embrulhado em /embed/proxy — o iframe sandboxed não
 * consegue reproduzir (CSP impede requests same-origin ao googlevideo).
 */
export function isBloggerEmbed(url: string): boolean {
  if (/blogger\.com\/video\.g\?token=/i.test(url)) return true;
  try {
    if (url.includes("/embed/proxy?")) {
      const u = new URL(url);
      const inner = u.searchParams.get("url");
      if (inner && /blogger\.com\/video\.g\?token=/i.test(inner)) return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function VideoPlayer({
  src,
  posterUrl,
  embedUrl,
  animeSlug,
  episodeNumber,
  malId,
  anilistId,
  nextEpisode,
  animeTitle,
  animeCoverImage,
  getStartAt,
  preloadOnly = false,
  onPlaybackError,
  onTimeUpdate,
  onEpisodeCompleted,
}: VideoPlayerProps) {
  const bloggerSource =
    embedUrl && isBloggerEmbed(embedUrl)
      ? embedUrl
      : src && isBloggerEmbed(src)
        ? src
        : null;

  if (bloggerSource) {
    return (
      <BloggerFallback
        onRetry={() => onPlaybackError?.(0)}
        animeTitle={animeTitle}
        episodeNumber={episodeNumber}
      />
    );
  }

  if (embedUrl && isProxyEmbed(embedUrl)) {
    return (
      <EmbedPlayer
        embedUrl={embedUrl}
        animeSlug={animeSlug}
        episodeNumber={episodeNumber}
        nextEpisode={nextEpisode}
        animeTitle={animeTitle}
      />
    );
  }
  if (src && isYouTubeEmbed(src)) {
    return (
      <EmbedPlayer
        embedUrl={src}
        animeSlug={animeSlug}
        episodeNumber={episodeNumber}
        nextEpisode={nextEpisode}
        animeTitle={animeTitle}
      />
    );
  }
  return (
    <NativeVideoPlayer
      src={src}
      posterUrl={posterUrl}
      animeSlug={animeSlug}
      episodeNumber={episodeNumber}
      malId={malId}
      anilistId={anilistId}
      nextEpisode={nextEpisode}
      animeTitle={animeTitle}
      animeCoverImage={animeCoverImage}
      getStartAt={getStartAt}
      preloadOnly={preloadOnly}
      onPlaybackError={onPlaybackError}
      onTimeUpdate={onTimeUpdate}
      onEpisodeCompleted={onEpisodeCompleted}
    />
  );
}

/** Modo embed interno (iframe via proxy do backend): sem XFO, carrega direto. */
function EmbedPlayer({
  embedUrl,
  animeSlug,
  episodeNumber,
  nextEpisode,
  animeTitle,
}: {
  embedUrl: string;
  animeSlug?: string;
  episodeNumber?: number;
  nextEpisode?: number | null;
  animeTitle?: string;
}) {
  const title =
    animeTitle && episodeNumber != null
      ? `${animeTitle} — Episódio ${episodeNumber}`
      : "Player de vídeo";

  useEffect(() => {
    if (!animeSlug || episodeNumber == null) return;
    fetch(`${API_URL}/episode/${animeSlug}/${episodeNumber}/views`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }, [animeSlug, episodeNumber]);

  return (
    <div className="relative group">
      {animeSlug && nextEpisode != null && (
        <Link
          href={`/animes/${animeSlug}/${nextEpisode}`}
          aria-label={`Pular para o episódio ${nextEpisode}`}
          className="absolute bottom-3 right-3 z-10 inline-flex min-h-9 items-center gap-1.5 rounded-md border border-white/15 bg-ink/70 px-2.5 py-1 font-mono text-caption font-medium text-snow/80 shadow-lg backdrop-blur-sm opacity-0 transition-[opacity,border-color,color] duration-200 group-hover:opacity-100 hover:border-ice/60 hover:text-ice focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          Próximo
          <span aria-hidden="true">›</span>
        </Link>
      )}
      <iframe
        src={embedUrl}
        title={title}
        allowFullScreen
        className="video-frame"
        style={{ border: 0 }}
      />
    </div>
  );
}

/**
 * Fallback para fontes Blogger: quando o backend não consegue resolver o token
 * para .mp4 via Chromium, o player iframe sandboxed não funciona (CSP bloqueia
 * requests ao googlevideo). Mostra mensagem explicativa + botão de retry que
 * dispara re-extração.
 */
function BloggerFallback({
  onRetry,
  animeTitle,
  episodeNumber,
}: {
  onRetry: () => void;
  animeTitle?: string;
  episodeNumber?: number;
}) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = useCallback(() => {
    setRetrying(true);
    onRetry();
  }, [onRetry]);

  return (
    <div className="video-frame flex flex-col items-center justify-center gap-4 text-center">
      <svg
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-mist"
      >
        <circle cx="12" cy="12" r="10" />
        <polygon points="10 8 16 12 10 16 10 8" />
      </svg>
      <div>
        <p className="text-body-sm text-snow font-medium">
          Vídeo indisponível no momento
        </p>
        <p className="mt-1 text-caption text-mist">
          A fonte está sendo re-extraída. Tente novamente em alguns segundos.
        </p>
      </div>
      <button
        type="button"
        onClick={handleRetry}
        disabled={retrying}
        className="btn-ghost"
      >
        {retrying ? "Re-extraindo..." : "Tentar novamente"}
      </button>
    </div>
  );
}

const AUTO_NEXT_STORAGE_KEY = "animesice:player:auto-next";
const AUTO_SKIP_OP_STORAGE_KEY = "animesice:player:auto-skip-op";

function readBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function writeBoolPref(key: string, value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "true" : "false");
  } catch {
    /* ignore storage errors */
  }
}

function NativeVideoPlayer({
  src,
  posterUrl,
  animeSlug,
  episodeNumber,
  malId,
  anilistId,
  nextEpisode,
  animeTitle,
  animeCoverImage,
  getStartAt,
  preloadOnly = false,
  onPlaybackError,
  onTimeUpdate,
  onEpisodeCompleted,
}: {
  src: string;
  posterUrl?: string;
  animeSlug?: string;
  episodeNumber?: number;
  malId?: number | null;
  anilistId?: number | null;
  nextEpisode?: number | null;
  animeTitle?: string;
  animeCoverImage?: string | null;
  getStartAt?: () => number;
  preloadOnly?: boolean;
  onPlaybackError?: (currentTime: number) => void;
  onTimeUpdate?: (currentTime: number) => void;
  onEpisodeCompleted?: (episodeNumber: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const preloadOnlyRef = useRef(preloadOnly);
  const wasPreloadOnlyRef = useRef(preloadOnly);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [fatalError, setFatalError] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [watchToast, setWatchToast] = useState(0);
  const [autoSkipToast, setAutoSkipToast] = useState(false);
  const [nextEpisodeCountdown, setNextEpisodeCountdown] = useState<number | null>(null);
  const [autoNext, setAutoNext] = useState<boolean>(() =>
    readBoolPref(AUTO_NEXT_STORAGE_KEY, true),
  );
  const [autoSkipOp, setAutoSkipOp] = useState<boolean>(() =>
    readBoolPref(AUTO_SKIP_OP_STORAGE_KEY, false),
  );
  const skipSegmentsRef = useRef<SkipSegment[]>([]);
  const fetchedSkipKeyRef = useRef<string | null>(null);
  const autoSkippedRef = useRef<Set<string>>(new Set());
  const [activeSkip, setActiveSkip] = useState<SkipSegment | null>(null);
  const autoNextRef = useRef(autoNext);
  const autoSkipOpRef = useRef(autoSkipOp);
  const nextEpisodeRef = useRef(nextEpisode);
  const onEpisodeCompletedRef = useRef(onEpisodeCompleted);
  const viewsSentKeyRef = useRef<string | null>(null);
  const completedRef = useRef(false);
  const guestMetaRef = useRef({
    title: animeTitle,
    coverImage: animeCoverImage,
    posterUrl,
  });

  useEffect(() => {
    guestMetaRef.current = {
      title: animeTitle,
      coverImage: animeCoverImage,
      posterUrl,
    };
  }, [animeTitle, animeCoverImage, posterUrl]);

  useEffect(() => {
    preloadOnlyRef.current = preloadOnly;
    const video = videoRef.current;
    if (preloadOnly) {
      wasPreloadOnlyRef.current = true;
      if (video) {
        video.muted = true;
        if (!video.paused) video.pause();
      }
      return;
    }
    if (wasPreloadOnlyRef.current) {
      wasPreloadOnlyRef.current = false;
      if (video) {
        video.muted = false;
        void video.play().catch(() => {});
      }
    }
  }, [preloadOnly]);

  useEffect(() => {
    completedRef.current = false;
  }, [animeSlug, episodeNumber]);

  useEffect(() => {
    autoNextRef.current = autoNext;
  }, [autoNext]);

  useEffect(() => {
    autoSkipOpRef.current = autoSkipOp;
  }, [autoSkipOp]);

  useEffect(() => {
    nextEpisodeRef.current = nextEpisode;
  }, [nextEpisode]);

  useEffect(() => {
    onEpisodeCompletedRef.current = onEpisodeCompleted;
  }, [onEpisodeCompleted]);

  const toggleAutoNext = useCallback(() => {
    const next = !autoNextRef.current;
    autoNextRef.current = next;
    writeBoolPref(AUTO_NEXT_STORAGE_KEY, next);
    setAutoNext(next);
    if (!next) setNextEpisodeCountdown(null);
  }, []);

  const toggleAutoSkipOp = useCallback(() => {
    const next = !autoSkipOpRef.current;
    autoSkipOpRef.current = next;
    writeBoolPref(AUTO_SKIP_OP_STORAGE_KEY, next);
    setAutoSkipOp(next);
  }, []);

  const syncActiveSkip = useCallback(() => {
    const video = videoRef.current;
    const next = video
      ? findActiveSkipSegment(skipSegmentsRef.current, video.currentTime)
      : null;
    setActiveSkip((prev) =>
      prev?.type === next?.type &&
      prev?.start === next?.start &&
      prev?.end === next?.end
        ? prev
        : next,
    );
  }, []);

  useEffect(() => {
    skipSegmentsRef.current = [];
    fetchedSkipKeyRef.current = null;
    autoSkippedRef.current.clear();
    setActiveSkip(null);
  }, [malId, anilistId, episodeNumber]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || fatalError || episodeNumber == null || episodeNumber < 1) {
      return;
    }

    const validMal =
      typeof malId === "number" && Number.isSafeInteger(malId) && malId > 0
        ? malId
        : null;
    const validAnilist =
      typeof anilistId === "number" &&
      Number.isSafeInteger(anilistId) &&
      anilistId > 0
        ? anilistId
        : null;
    const idKey = validMal ? "malId" : validAnilist ? "anilistId" : null;
    const idValue = validMal ?? validAnilist;
    if (!idKey || !idValue) return;

    const controller = new AbortController();
    const loadSkipTimes = async () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const duration = Math.ceil(video.duration);
      const key = `${idKey}:${idValue}:${episodeNumber}:${duration}`;
      if (fetchedSkipKeyRef.current === key) return;
      fetchedSkipKeyRef.current = key;

      try {
        const response = await fetch(
          `/api/skip-times?${idKey}=${idValue}&episode=${episodeNumber}&duration=${duration}`,
          { signal: controller.signal },
        );
        if (!response.ok || controller.signal.aborted) return;
        const payload: unknown = await response.json();
        if (controller.signal.aborted) return;
        skipSegmentsRef.current = normalizeSkipSegments(payload);
        syncActiveSkip();
      } catch {
        // Ignora falhas de marcação para manter a reprodução intacta.
      }
    };

    const onLoadedMetadata = () => {
      void loadSkipTimes();
      syncActiveSkip();
    };
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("timeupdate", syncActiveSkip);
    video.addEventListener("seeked", syncActiveSkip);
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      onLoadedMetadata();
    }

    return () => {
      controller.abort();
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("timeupdate", syncActiveSkip);
      video.removeEventListener("seeked", syncActiveSkip);
    };
  }, [malId, anilistId, episodeNumber, retryAttempt, fatalError, syncActiveSkip]);

  const handleSkip = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const segment =
      activeSkip ?? findActiveSkipSegment(skipSegmentsRef.current, video.currentTime);
    if (!segment) return;
    video.currentTime = skipTargetTime(segment, video.duration);
    syncActiveSkip();
  }, [activeSkip, syncActiveSkip]);

  const tryAutoSkipOp = useCallback(() => {
    if (!autoSkipOpRef.current) return;
    const video = videoRef.current;
    if (!video || video.paused || video.ended) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    const segment = findActiveSkipSegment(
      skipSegmentsRef.current,
      video.currentTime,
    );
    if (!segment || segment.type !== "op") return;
    const key = `${segment.type}:${segment.start}:${segment.end}`;
    if (autoSkippedRef.current.has(key)) return;
    autoSkippedRef.current.add(key);
    video.currentTime = skipTargetTime(segment, video.duration);
    setAutoSkipToast(true);
    syncActiveSkip();
  }, [syncActiveSkip]);

  useEffect(() => {
    if (!autoSkipOp || !activeSkip || activeSkip.type !== "op") return;
    tryAutoSkipOp();
  }, [autoSkipOp, activeSkip, tryAutoSkipOp]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlaySkip = () => tryAutoSkipOp();
    video.addEventListener("play", onPlaySkip);
    return () => video.removeEventListener("play", onPlaySkip);
  }, [tryAutoSkipOp, retryAttempt, fatalError]);

  useEffect(() => {
    if (!autoSkipToast) return;
    const timer = window.setTimeout(() => setAutoSkipToast(false), 3500);
    return () => window.clearTimeout(timer);
  }, [autoSkipToast]);

  useEffect(() => {
    setNextEpisodeCountdown(null);
    setAutoSkipToast(false);
    setWatchToast(0);
  }, [animeSlug, episodeNumber]);

  useEffect(() => {
    if (nextEpisodeCountdown === null || !animeSlug || nextEpisode == null) return;
    if (nextEpisodeCountdown === 0) {
      setNextEpisodeCountdown(null);
      router.push(`/animes/${animeSlug}/${nextEpisode}`);
      return;
    }
    const timer = window.setTimeout(
      () =>
        setNextEpisodeCountdown((countdown) =>
          countdown === null ? null : countdown - 1,
        ),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [animeSlug, nextEpisode, nextEpisodeCountdown, router]);

  useEffect(() => {
    if (!watchToast) return;
    const timer = setTimeout(() => setWatchToast(0), 4000);
    return () => clearTimeout(timer);
  }, [watchToast]);

  const safeSrc = safeImageSrc(src) ?? src;
  const safePoster = safeImageSrc(posterUrl, animeSlug, episodeNumber);
  const isM3u8 = safeSrc.toLowerCase().includes(".m3u8");

  const onPlaybackErrorRef = useRef(onPlaybackError);
  useEffect(() => {
    onPlaybackErrorRef.current = onPlaybackError;
  }, [onPlaybackError]);

  useEffect(() => {
    setFatalError(false);
  }, [safeSrc, animeSlug, episodeNumber]);

  useEffect(() => {
    if (fatalError) return;
    const video = videoRef.current;
    if (!video) return;

    let recoveryRequested = false;
    const requestRecovery = () => {
      if (recoveryRequested) return;
      recoveryRequested = true;
      setFatalError(true);
      onPlaybackErrorRef.current?.(video.currentTime || getStartAt?.() || 0);
    };

    // Certas CDNs/proxies não encerram a resposta quando a URL assinada
    // expirou. Nesse cenário o elemento não dispara `error`: permanece sem
    // metadata e o botão de play fica desabilitado. O watchdog transforma a
    // falha silenciosa no mesmo refresh forçado usado para erros explícitos.
    const metadataWatchdog = window.setTimeout(() => {
      if (video.readyState === HTMLMediaElement.HAVE_NOTHING) requestRecovery();
    }, 10_000);
    const clearMetadataWatchdog = () => window.clearTimeout(metadataWatchdog);

    const resume = () => {
      clearMetadataWatchdog();
      const startAt = getStartAt?.();
      if (startAt && Number.isFinite(startAt) && video.duration > startAt) {
        video.currentTime = startAt;
      }
    };
    const fatal = requestRecovery;
    video.addEventListener("loadedmetadata", resume);
    video.addEventListener("error", fatal);

    if (!isM3u8) {
      video.src = safeSrc;
      return () => {
        clearMetadataWatchdog();
        video.removeEventListener("loadedmetadata", resume);
        video.removeEventListener("error", fatal);
        video.removeAttribute("src");
        video.load();
      };
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = safeSrc;
      return () => {
        clearMetadataWatchdog();
        video.removeEventListener("loadedmetadata", resume);
        video.removeEventListener("error", fatal);
        video.removeAttribute("src");
        video.load();
      };
    }

    let hls: Hls | null = null;
    let destroyed = false;

    import("hls.js")
      .then(({ default: HlsCtor }) => {
        if (destroyed) return;
        if (!HlsCtor || !HlsCtor.isSupported()) {
          video.src = safeSrc;
          return;
        }
        hls = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 30,
          startFragPrefetch: true,
        });

        hls.on(HlsCtor.Events.ERROR, (_event, data) => {
          if (destroyed) return;
          if (data.fatal) {
            switch (data.type) {
              case HlsCtor.ErrorTypes.NETWORK_ERROR:
                hls?.startLoad();
                break;
              case HlsCtor.ErrorTypes.MEDIA_ERROR:
                hls?.recoverMediaError();
                break;
              default:
                setFatalError(true);
                onPlaybackErrorRef.current?.(video.currentTime || getStartAt?.() || 0);
                break;
            }
          }
        });

        hls.loadSource(safeSrc);
        hls.attachMedia(video);
      })
      .catch(() => {
        if (destroyed) return;
        video.src = safeSrc;
      });

    return () => {
      clearMetadataWatchdog();
      video.removeEventListener("loadedmetadata", resume);
      video.removeEventListener("error", fatal);
      destroyed = true;
      if (hls) {
        hls.destroy();
        hls = null;
      }
      video.removeAttribute("src");
      video.load();
    };
  }, [safeSrc, isM3u8, getStartAt, retryAttempt, fatalError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !animeSlug || episodeNumber == null) return;

    const viewsKey = `${animeSlug}:${episodeNumber}`;
    let progressTimer: ReturnType<typeof setInterval> | null = null;

    const startProgressTimer = () => {
      if (progressTimer) return;
      progressTimer = setInterval(() => {
        if (video && video.duration > 0) {
          sendProgress(video.currentTime, video.duration);
        }
      }, 15000);
    };

    const sendProgress = (
      progress: number,
      duration: number,
      completed?: boolean,
    ) => {
      if (!Number.isFinite(duration) || duration <= 0) return;
      if (authLoading) return;
      if (!user) {
        if (!completed && (!Number.isFinite(progress) || progress <= 0)) return;
        const meta = guestMetaRef.current;
        upsertLocalWatchHistory({
          slug: animeSlug,
          title: meta.title ?? animeSlug,
          coverImage: meta.coverImage ?? meta.posterUrl ?? null,
          thumbnailUrl: meta.posterUrl ?? meta.coverImage ?? null,
          episodeNumber,
          progress,
          duration,
          completed: Boolean(completed),
        });
        return;
      }
      void (async () => {
        try {
          const data = await api.updateProgress(
            animeSlug,
            episodeNumber,
            Math.floor(progress),
            Math.floor(duration),
            completed,
          );
          if (data?.watchCredited) setWatchToast(data.watchCredited);
        } catch {
          // silent
        }
      })();
    };

    const flushGuestProgress = () => {
      if (authLoading || user || completedRef.current) return;
      if (
        video &&
        Number.isFinite(video.duration) &&
        video.duration > 0 &&
        Number.isFinite(video.currentTime) &&
        video.currentTime > 0
      ) {
        sendProgress(video.currentTime, video.duration);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushGuestProgress();
      }
    };

    function onPlay() {
      if (preloadOnlyRef.current) return;
      if (video && !video.ended) {
        completedRef.current = false;
      }
      setNextEpisodeCountdown(null);
      if (viewsSentKeyRef.current !== viewsKey) {
        viewsSentKeyRef.current = viewsKey;
        fetch(`${API_URL}/episode/${animeSlug}/${episodeNumber}/views`, {
          method: "POST",
          credentials: "include",
        }).catch(() => {});
      }
      startProgressTimer();
    }

    function onPause() {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      if (video && video.duration > 0 && !video.ended && !completedRef.current) {
        sendProgress(video.currentTime, video.duration);
      }
    }

    function onEnded() {
      completedRef.current = true;
      if (episodeNumber != null) onEpisodeCompletedRef.current?.(episodeNumber);
      if (autoNextRef.current && nextEpisodeRef.current != null) {
        setNextEpisodeCountdown(5);
      }
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      if (video && video.duration > 0) {
        sendProgress(video.duration, video.duration, true);
      }
    }

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    window.addEventListener("pagehide", flushGuestProgress);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (!video.paused && !video.ended) {
      startProgressTimer();
    }

    return () => {
      flushGuestProgress();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      window.removeEventListener("pagehide", flushGuestProgress);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (progressTimer) clearInterval(progressTimer);
    };
  }, [animeSlug, episodeNumber, user, authLoading, retryAttempt, fatalError]);

  const retry = useCallback(() => {
    setFatalError(false);
    // O estado de erro desmonta o <video>, portanto o ref ainda está nulo
    // neste clique. A tentativa força o efeito da fonte a rodar novamente
    // depois que o elemento for remontado.
    setRetryAttempt((attempt) => attempt + 1);
  }, []);

  if (fatalError) {
    return (
      <div className="video-frame flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-body-sm text-mist">Falha ao carregar o vídeo.</p>
        <button type="button" onClick={retry} className="btn-ghost">
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        {animeSlug && nextEpisode != null && (
          <Link
            href={`/animes/${animeSlug}/${nextEpisode}`}
            aria-label={`Pular para o episódio ${nextEpisode}`}
            className="absolute right-3 top-3 z-10 inline-flex min-h-11 items-center gap-2 rounded-md border border-white/20 bg-ink/85 px-3 font-mono text-caption font-medium text-snow shadow-lg backdrop-blur-sm transition-colors hover:border-ice/60 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            Próximo episódio
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </Link>
        )}
        <video
          ref={videoRef}
          controls={!preloadOnly}
          muted={preloadOnly}
          playsInline
          preload={preloadOnly ? "auto" : "metadata"}
          poster={safePoster}
          aria-label={
            animeTitle && episodeNumber != null
              ? `${animeTitle} — Episódio ${episodeNumber}`
              : "Player de vídeo"
          }
          className="video-frame"
          onTimeUpdate={(event) =>
            onTimeUpdate?.(event.currentTarget.currentTime)
          }
        />
        {activeSkip && (
          <button
            type="button"
            onClick={handleSkip}
            className="absolute bottom-16 right-3 z-20 inline-flex min-h-11 items-center gap-2 rounded-md border border-ice/50 bg-ink/90 px-4 font-mono text-caption font-semibold text-snow shadow-lg backdrop-blur-sm transition-colors motion-reduce:transition-none hover:border-ice hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice sm:bottom-20"
          >
            {skipSegmentLabel(activeSkip.type)}
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="5 4 15 12 5 20 5 4" />
              <line x1="19" y1="5" x2="19" y2="19" />
            </svg>
          </button>
        )}
        {nextEpisodeCountdown !== null && nextEpisode != null && (
          <div className="absolute inset-x-3 top-1/2 z-10 mx-auto flex w-fit -translate-y-1/2 flex-col items-center gap-2 rounded-lg border border-hairline bg-ink/90 px-5 py-4 text-center shadow-xl backdrop-blur-sm">
            <p className="text-body-sm text-snow">
              Próximo episódio em {nextEpisodeCountdown}…
            </p>
            <button
              type="button"
              onClick={() => setNextEpisodeCountdown(null)}
              className="min-h-11 rounded-md border border-white/20 px-4 font-mono text-caption text-mist transition-colors hover:border-ice/60 hover:text-snow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              Cancelar
            </button>
          </div>
        )}
        {autoSkipToast && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none absolute left-3 z-20 rounded-full border border-ice/40 bg-ink/90 px-3 py-1.5 font-mono text-caption text-ice shadow-lg backdrop-blur-sm ${
              animeSlug && nextEpisode != null ? "top-16 sm:top-3" : "top-3"
            }`}
          >
            Abertura pulada automaticamente
          </div>
        )}
        {watchToast > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute right-3 bottom-3 rounded-full border border-hairline bg-panel/90 px-3 py-1.5 text-body-sm text-snow shadow-lg"
          >
            +{watchToast} Cristais por assistir
          </div>
        )}
      </div>
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Preferências do player"
      >
        <button
          type="button"
          onClick={toggleAutoNext}
          aria-pressed={autoNext}
          aria-label="Auto-próximo: reprodução automática do próximo episódio"
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
            autoNext
              ? "border-ice/50 bg-ice/10 text-ice"
              : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${autoNext ? "bg-ice" : "bg-mist/40"}`}
          />
          Auto-próximo
        </button>
        <button
          type="button"
          onClick={toggleAutoSkipOp}
          aria-pressed={autoSkipOp}
          aria-label="OP automático: avançar abertura automaticamente"
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
            autoSkipOp
              ? "border-ice/50 bg-ice/10 text-ice"
              : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${autoSkipOp ? "bg-ice" : "bg-mist/40"}`}
          />
          OP automático
        </button>
      </div>
    </div>
  );
}

export default VideoPlayer;

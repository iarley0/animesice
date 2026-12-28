"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import type Hls from "hls.js";
import type { Socket } from "socket.io-client";
import { safeImageSrc } from "@/lib/url";
import { API_URL, isProxyEmbed } from "@/lib/api";
import { formatPlaybackTime } from "@/lib/watch2gether";
import { isYouTubeEmbed, isBloggerEmbed } from "@/components/common/VideoPlayer";

interface SyncedVideoPlayerProps {
  src: string;
  posterUrl?: string;
  embedUrl?: string | null;
  animeSlug?: string;
  episodeNumber?: number;
  animeTitle?: string;
  socket: Socket | null;
  roomSlug: string;
  isHost: boolean;
  currentUserId?: string;
  controlLocked?: boolean;
  resumeAtSec?: number;
  onPlaybackError?: (currentTime: number) => void;
}

interface PlayerSyncPayload {
  currentTime: number;
  isPlaying: boolean;
  origin: string;
}

type FullscreenVideoElement = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

type FullscreenContainerElement = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

const SYNC_TOLERANCE_SEC = 0.75;
const SYNC_DEBOUNCE_MS = 500;
const TIME_SYNC_INTERVAL_MS = 5000;
const APPLYING_SYNC_GUARD_MS = 800;
const GUEST_UI_HIDE_MS = 3500;

function isDocumentFullscreen(video: HTMLVideoElement | null): boolean {
  const doc = document as FullscreenDocument;
  const v = video as FullscreenVideoElement | null;
  return Boolean(
    doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      v?.webkitDisplayingFullscreen,
  );
}

function toggleElementFullscreen(
  container: HTMLDivElement | null,
  video: HTMLVideoElement | null,
): void {
  const doc = document as FullscreenDocument;
  const v = video as FullscreenVideoElement | null;
  const c = container as FullscreenContainerElement | null;

  if (doc.fullscreenElement) {
    void doc.exitFullscreen?.().catch(() => {});
    return;
  }
  if (doc.webkitFullscreenElement) {
    void doc.webkitExitFullscreen?.();
    return;
  }
  if (v?.webkitDisplayingFullscreen) {
    v.webkitExitFullscreen?.();
    return;
  }

  if (c?.requestFullscreen) {
    void c.requestFullscreen().catch(() => {
      v?.webkitEnterFullscreen?.();
    });
    return;
  }
  if (c?.webkitRequestFullscreen) {
    void c.webkitRequestFullscreen();
    return;
  }
  if (v?.webkitEnterFullscreen) {
    v.webkitEnterFullscreen();
  }
}

export function SyncedVideoPlayer({
  src,
  posterUrl,
  embedUrl,
  animeSlug,
  episodeNumber,
  animeTitle,
  socket,
  roomSlug,
  isHost,
  currentUserId,
  controlLocked = true,
  resumeAtSec = 0,
  onPlaybackError,
}: SyncedVideoPlayerProps) {
  if (
    (embedUrl && isBloggerEmbed(embedUrl)) ||
    (src && isBloggerEmbed(src))
  ) {
    return (
      <div className="flex aspect-video w-full max-h-[70dvh] flex-col items-center justify-center gap-4 bg-black px-6 text-center">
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
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polygon points="10 8 16 12 10 16 10 8" />
        </svg>
        <div>
          <p className="text-body-sm font-medium text-snow">
            Vídeo indisponível no momento
          </p>
          <p className="mt-1 text-caption text-mist">
            A fonte está sendo re-extraída. Tente novamente em alguns segundos.
          </p>
        </div>
        {onPlaybackError && (
          <button
            type="button"
            onClick={() => onPlaybackError(0)}
            className="btn-ghost min-h-11"
          >
            Tentar novamente
          </button>
        )}
      </div>
    );
  }
  if (embedUrl && (isProxyEmbed(embedUrl) || isYouTubeEmbed(embedUrl))) {
    return (
      <EmbedPlayer
        embedUrl={embedUrl}
        animeSlug={animeSlug}
        episodeNumber={episodeNumber}
        animeTitle={animeTitle}
        socket={socket}
        roomSlug={roomSlug}
        isHost={isHost}
        controlLocked={controlLocked}
      />
    );
  }
  if (src && isYouTubeEmbed(src)) {
    return (
      <EmbedPlayer
        embedUrl={src}
        animeSlug={animeSlug}
        episodeNumber={episodeNumber}
        animeTitle={animeTitle}
        socket={socket}
        roomSlug={roomSlug}
        isHost={isHost}
        controlLocked={controlLocked}
      />
    );
  }
  return (
    <NativeSyncedPlayer
      src={src}
      posterUrl={posterUrl}
      animeSlug={animeSlug}
      episodeNumber={episodeNumber}
      animeTitle={animeTitle}
      socket={socket}
      roomSlug={roomSlug}
      isHost={isHost}
      currentUserId={currentUserId}
      controlLocked={controlLocked}
      resumeAtSec={resumeAtSec}
      onPlaybackError={onPlaybackError}
    />
  );
}

function EmbedPlayer({
  embedUrl,
  animeSlug,
  episodeNumber,
  animeTitle,
  socket,
  roomSlug,
  isHost,
  controlLocked,
}: {
  embedUrl: string;
  animeSlug?: string;
  episodeNumber?: number;
  animeTitle?: string;
  socket: Socket | null;
  roomSlug: string;
  isHost: boolean;
  controlLocked: boolean;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const embedContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSyncSentRef = useRef(0);
  const bridgeReadyRef = useRef(false);
  const isYt = isYouTubeEmbed(embedUrl);
  const [bridgeStatus, setBridgeStatus] = useState<
    "connecting" | "ready" | "unavailable"
  >(isYt ? "unavailable" : "connecting");
  const [embedMuted, setEmbedMuted] = useState(false);
  const [embedVolume, setEmbedVolume] = useState(100);
  const [embedFullscreen, setEmbedFullscreen] = useState(false);
  const title =
    animeTitle && episodeNumber != null
      ? `${animeTitle} — Episódio ${episodeNumber}`
      : "Player de vídeo";

  useEffect(() => {
    bridgeReadyRef.current = false;
    setBridgeStatus(isYt ? "unavailable" : "connecting");
  }, [embedUrl, isYt]);

  useEffect(() => {
    const syncFullscreen = () => {
      setEmbedFullscreen(isDocumentFullscreen(null));
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("webkitfullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("webkitfullscreenchange", syncFullscreen);
    };
  }, []);

  useEffect(() => {
    if (!animeSlug || episodeNumber == null) return;
    fetch(`${API_URL}/episode/${animeSlug}/${episodeNumber}/views`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }, [animeSlug, episodeNumber]);

  const postToBridge = useCallback((message: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: "animesice:watch-party", ...message },
      "*",
    );
  }, []);

  useEffect(() => {
    if (isYt) return;
    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== iframeRef.current?.contentWindow ||
        event.data?.type !== "animesice:watch-party"
      ) return;

      const eventName = event.data.event as string;
      if (eventName === "bridge-ready" || eventName === "ready") {
        bridgeReadyRef.current = true;
        setBridgeStatus("ready");
        postToBridge({
          command: "setRole",
          role: isHost || !controlLocked ? "host" : "viewer",
        });
        postToBridge({ command: "getState" });
        return;
      }
      if (eventName === "unavailable") {
        setBridgeStatus("unavailable");
        return;
      }
      if (eventName === "autoplay-blocked") {
        bridgeReadyRef.current = true;
        setBridgeStatus("ready");
        return;
      }
      if (eventName === "volume") {
        if (typeof event.data.muted === "boolean") setEmbedMuted(event.data.muted);
        if (Number.isFinite(event.data.volume)) {
          setEmbedVolume(Math.round(Math.min(1, Math.max(0, event.data.volume)) * 100));
        }
        return;
      }
      if (eventName !== "state" || !socket?.connected) return;
      if (typeof event.data.muted === "boolean") setEmbedMuted(event.data.muted);
      if (Number.isFinite(event.data.volume)) {
        setEmbedVolume(Math.round(Math.min(1, Math.max(0, event.data.volume)) * 100));
      }

      if (!isHost && controlLocked) {
        socket.emit("requestSync", { slug: roomSlug });
        return;
      }
      if (!Number.isFinite(event.data.currentTime)) return;
      const now = Date.now();
      if (now - lastSyncSentRef.current < SYNC_DEBOUNCE_MS) return;
      lastSyncSentRef.current = now;
      socket.emit("playerSync", {
        slug: roomSlug,
        currentTime: event.data.currentTime,
        isPlaying: Boolean(event.data.isPlaying),
      });
    };

    window.addEventListener("message", onMessage);
    const unavailableTimer = window.setTimeout(() => {
      if (!bridgeReadyRef.current) {
        setBridgeStatus("unavailable");
      }
    }, 8000);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(unavailableTimer);
    };
  }, [controlLocked, isHost, isYt, postToBridge, roomSlug, socket]);

  useEffect(() => {
    if (isYt || !socket) return;
    const onPlayerSync = (data: PlayerSyncPayload) => {
      if (!isHost || !controlLocked) {
        postToBridge({ command: "apply", ...data });
      }
    };
    const requestSync = () => {
      postToBridge({
        command: "setRole",
        role: isHost || !controlLocked ? "host" : "viewer",
      });
      if (!isHost) socket.emit("requestSync", { slug: roomSlug });
    };
    socket.on("playerSync", onPlayerSync);
    socket.on("connect", requestSync);
    requestSync();
    return () => {
      socket.off("playerSync", onPlayerSync);
      socket.off("connect", requestSync);
    };
  }, [controlLocked, isHost, isYt, postToBridge, roomSlug, socket]);

  const showGuestEmbedControls = !isHost && controlLocked;

  return (
    <div
      ref={embedContainerRef}
      className="watch-party-player relative w-full bg-black"
    >
      <iframe
        ref={iframeRef}
        src={embedUrl}
        title={title}
        allowFullScreen
        allow="autoplay; fullscreen"
        onLoad={() => {
          if (isYt) return;
          if (!bridgeReadyRef.current) {
            setBridgeStatus("connecting");
          }
          postToBridge({
            command: "setRole",
            role: isHost || !controlLocked ? "host" : "viewer",
          });
          postToBridge({ command: "getState" });
        }}
        className="watch-party-media block aspect-video w-full max-h-[70dvh] bg-black lg:max-h-[min(70dvh,calc(100dvh-17rem))]"
        style={{ border: 0 }}
      />
      {showGuestEmbedControls && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center gap-1 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-2 pt-6 pb-1.5 sm:gap-2 sm:px-3 sm:pb-2">
          {!isYt && bridgeStatus === "ready" && (
            <>
              <button
                type="button"
                aria-label={embedMuted ? "Ativar som" : "Silenciar"}
                onClick={() => {
                  const nextMuted = !embedMuted;
                  setEmbedMuted(nextMuted);
                  postToBridge({ command: "setMuted", muted: nextMuted });
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                {embedMuted ? <MutedIcon /> : <VolumeIcon />}
              </button>
              <div className="flex min-h-11 items-center">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={embedMuted ? 0 : embedVolume}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setEmbedVolume(nextVal);
                    setEmbedMuted(nextVal === 0);
                    postToBridge({ command: "setVolume", volume: nextVal / 100 });
                  }}
                  className="guest-volume w-16 sm:w-24"
                  aria-label="Volume"
                />
              </div>
              <button
                type="button"
                aria-label="Sincronizar reprodução com o host"
                onClick={() => socket?.emit("requestSync", { slug: roomSlug })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                <SyncIcon />
              </button>
            </>
          )}
          <span className="flex-1" />
          <button
            type="button"
            aria-label={embedFullscreen ? "Sair da tela cheia" : "Tela cheia"}
            onClick={() => toggleElementFullscreen(embedContainerRef.current, null)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            {embedFullscreen ? <FullscreenExitIcon /> : <FullscreenEnterIcon />}
          </button>
        </div>
      )}
      <div className="pointer-events-none absolute top-2 right-2 rounded bg-black/75 px-2 py-1 text-caption text-mist">
        {isYt
          ? "YouTube · sem sincronização automática"
          : bridgeStatus === "ready"
            ? isHost
              ? "Host · embed sincronizado"
              : controlLocked
                ? "Embed sincronizado"
                : "Embed sincronizado · livre"
            : bridgeStatus === "unavailable"
              ? "Este player não oferece sincronização"
              : "Conectando ao player..."}
      </div>
    </div>
  );
}

function NativeSyncedPlayer({
  src,
  posterUrl,
  animeSlug,
  episodeNumber,
  animeTitle,
  socket,
  roomSlug,
  isHost,
  currentUserId,
  controlLocked,
  resumeAtSec,
  onPlaybackError,
}: {
  src: string;
  posterUrl?: string;
  animeSlug?: string;
  episodeNumber?: number;
  animeTitle?: string;
  socket: Socket | null;
  roomSlug: string;
  isHost: boolean;
  currentUserId?: string;
  controlLocked: boolean;
  resumeAtSec: number;
  onPlaybackError?: (currentTime: number) => void;
}) {
  const canControl = isHost || !controlLocked;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSyncSentRef = useRef<number>(0);
  const lastSyncPlayingRef = useRef<boolean | null>(null);
  const isApplyingSyncRef = useRef(false);
  const appliedResumeRef = useRef(false);
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSyncRef = useRef<PlayerSyncPayload | null>(null);
  const guestUiHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPlaybackErrorRef = useRef(onPlaybackError);

  const [synced, setSynced] = useState(isHost);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  // Host starts with audio enabled (matches normal VideoPlayer). Guests start
  // muted so browser autoplay policies do not block synced playback.
  const [audioUnlocked, setAudioUnlocked] = useState(isHost);
  const [fatalError, setFatalError] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);

  // Guest overlay state (mirrors native player feedback cleanly on PC & mobile)
  const [guestUiVisible, setGuestUiVisible] = useState(true);
  const [guestMuted, setGuestMuted] = useState(!isHost);
  const [guestVolume, setGuestVolume] = useState(100);
  const [guestFullscreen, setGuestFullscreen] = useState(false);
  const [guestPlaying, setGuestPlaying] = useState(false);
  const [guestCurrentTime, setGuestCurrentTime] = useState(0);
  const [guestDuration, setGuestDuration] = useState(0);

  const safeSrc = safeImageSrc(src) ?? src;
  const safePoster = safeImageSrc(posterUrl, animeSlug, episodeNumber);
  const isM3u8 = safeSrc.toLowerCase().includes(".m3u8");

  useEffect(() => {
    onPlaybackErrorRef.current = onPlaybackError;
  }, [onPlaybackError]);

  useEffect(() => {
    if (isHost) {
      setAudioUnlocked(true);
      setSynced(true);
    }
  }, [isHost]);

  useEffect(() => {
    setFatalError(false);
    setGuestCurrentTime(0);
    setGuestDuration(0);
  }, [safeSrc, animeSlug, episodeNumber]);

  const sendSync = useCallback(
    (currentTime: number, isPlaying: boolean, immediate = false) => {
      if (!socket?.connected || !canControl) return;
      const now = Date.now();
      if (
        !immediate &&
        isPlaying === lastSyncPlayingRef.current &&
        now - lastSyncSentRef.current < SYNC_DEBOUNCE_MS
      ) {
        return;
      }
      lastSyncSentRef.current = now;
      lastSyncPlayingRef.current = isPlaying;
      socket.emit("playerSync", {
        slug: roomSlug,
        currentTime,
        isPlaying,
      });
    },
    [socket, roomSlug, canControl],
  );

  const applySync = useCallback((data: PlayerSyncPayload) => {
    const video = videoRef.current;
    if (!video) return;
    if (video.readyState === HTMLMediaElement.HAVE_NOTHING) {
      pendingSyncRef.current = data;
      return;
    }

    pendingSyncRef.current = null;
    const targetTime = data.currentTime;
    const diff = Math.abs(video.currentTime - targetTime);

    const playbackMatches = data.isPlaying ? !video.paused : video.paused;
    setSynced(diff < SYNC_TOLERANCE_SEC * 2 && playbackMatches);

    isApplyingSyncRef.current = true;
    if (diff >= SYNC_TOLERANCE_SEC) {
      video.currentTime = Math.max(0, targetTime);
    }

    if (data.isPlaying && video.paused) {
      video.play().then(() => {
        setPlaybackBlocked(false);
        setSynced(true);
      }).catch(() => {
        setPlaybackBlocked(true);
        setSynced(false);
      });
    } else if (!data.isPlaying && !video.paused) {
      video.pause();
      setSynced(diff < SYNC_TOLERANCE_SEC * 2);
    }

    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      isApplyingSyncRef.current = false;
    }, APPLYING_SYNC_GUARD_MS);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !audioUnlocked;
  }, [audioUnlocked, retryAttempt]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const applyPendingSync = () => {
      if (!appliedResumeRef.current && resumeAtSec > 0) {
        appliedResumeRef.current = true;
        if (Math.abs(video.currentTime - resumeAtSec) >= SYNC_TOLERANCE_SEC) {
          video.currentTime = resumeAtSec;
        }
      }
      if (pendingSyncRef.current) applySync(pendingSyncRef.current);
    };
    video.addEventListener("loadedmetadata", applyPendingSync);
    return () => video.removeEventListener("loadedmetadata", applyPendingSync);
  }, [applySync, retryAttempt, resumeAtSec]);

  useEffect(() => {
    if (!socket) return;

    const onPlayerSync = (data: PlayerSyncPayload) => {
      // Ignore echoed sync sent by this user.
      if (currentUserId && data.origin === currentUserId) return;
      // When locked, host ignores non-system sync updates.
      if (
        isHost &&
        controlLocked &&
        data.origin !== "host-left" &&
        data.origin !== "room-ended"
      ) {
        return;
      }
      applySync(data);
    };

    socket.on("playerSync", onPlayerSync);

    const requestCurrentSync = () => {
      if (!isHost) socket.emit("requestSync", { slug: roomSlug });
    };
    socket.on("connect", requestCurrentSync);

    requestCurrentSync();

    return () => {
      socket.off("playerSync", onPlayerSync);
      socket.off("connect", requestCurrentSync);
    };
  }, [socket, roomSlug, isHost, controlLocked, currentUserId, applySync]);

  useEffect(() => {
    if (fatalError) return;
    const video = videoRef.current;
    if (!video) return;

    let recoveryRequested = false;
    const requestRecovery = () => {
      if (recoveryRequested) return;
      recoveryRequested = true;
      setFatalError(true);
      onPlaybackErrorRef.current?.(video.currentTime || resumeAtSec || 0);
    };

    const metadataWatchdog = window.setTimeout(() => {
      if (video.readyState === HTMLMediaElement.HAVE_NOTHING) requestRecovery();
    }, 10_000);
    const clearMetadataWatchdog = () => window.clearTimeout(metadataWatchdog);

    video.addEventListener("loadedmetadata", clearMetadataWatchdog);
    video.addEventListener("error", requestRecovery);

    if (!isM3u8) {
      video.src = safeSrc;
      return () => {
        clearMetadataWatchdog();
        video.removeEventListener("loadedmetadata", clearMetadataWatchdog);
        video.removeEventListener("error", requestRecovery);
        video.removeAttribute("src");
        video.load();
      };
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = safeSrc;
      return () => {
        clearMetadataWatchdog();
        video.removeEventListener("loadedmetadata", clearMetadataWatchdog);
        video.removeEventListener("error", requestRecovery);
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
                hls?.destroy();
                hls = null;
                requestRecovery();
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
      video.removeEventListener("loadedmetadata", clearMetadataWatchdog);
      video.removeEventListener("error", requestRecovery);
      destroyed = true;
      if (hls) {
        hls.destroy();
        hls = null;
      }
      video.removeAttribute("src");
      video.load();
    };
  }, [safeSrc, isM3u8, retryAttempt, fatalError, resumeAtSec]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !animeSlug || episodeNumber == null) return;

    let viewsSent = false;
    let progressTimer: ReturnType<typeof setInterval> | null = null;
    let timeSyncTimer: ReturnType<typeof setInterval> | null = null;

    async function sendProgress(progress: number, duration: number, completed?: boolean) {
      if (socket?.connected && episodeNumber != null) {
        socket.emit("saveProgress", {
          slug: roomSlug,
          episodeNumber,
          progressSec: Math.floor(progress),
        });
      }
      try {
        await fetch(`${API_URL}/watch-history/${animeSlug}/${episodeNumber}`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            progress: Math.floor(progress),
            duration: Math.floor(duration),
            completed,
          }),
        });
      } catch {}
    }

    function onPlay() {
      setGuestPlaying(true);
      if (!viewsSent) {
        viewsSent = true;
        fetch(`${API_URL}/episode/${animeSlug}/${episodeNumber}/views`, {
          method: "POST",
          credentials: "include",
        }).catch(() => {});
      }
      if (!progressTimer) {
        progressTimer = setInterval(() => {
          if (video && video.duration > 0) {
            sendProgress(video.currentTime, video.duration);
          }
        }, 15000);
      }

      if (canControl && !isApplyingSyncRef.current) {
        sendSync(video!.currentTime, true, true);
      }
      if (isHost && !timeSyncTimer) {
        timeSyncTimer = setInterval(() => {
          const v = videoRef.current;
          if (v && !v.paused) {
            sendSync(v.currentTime, true, false);
          }
        }, TIME_SYNC_INTERVAL_MS);
      }
    }

    function onPause() {
      setGuestPlaying(false);
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      if (timeSyncTimer) {
        clearInterval(timeSyncTimer);
        timeSyncTimer = null;
      }
      if (video && video.duration > 0) {
        sendProgress(video.currentTime, video.duration);
      }
      if (canControl && !isApplyingSyncRef.current) {
        sendSync(video!.currentTime, false, true);
      }
    }

    function onSeeked() {
      if (isApplyingSyncRef.current) return;
      const v = videoRef.current;
      if (canControl && v) {
        sendSync(v.currentTime, !v.paused, true);
      }
    }

    function onEnded() {
      setGuestPlaying(false);
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      if (timeSyncTimer) {
        clearInterval(timeSyncTimer);
        timeSyncTimer = null;
      }
      if (video && video.duration > 0) {
        sendProgress(video.duration, video.duration, true);
      }
      if (canControl && socket?.connected) {
        socket.emit("episodeEnded", { slug: roomSlug, episodeNumber });
      }
    }

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("ended", onEnded);

    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("ended", onEnded);
      if (progressTimer) clearInterval(progressTimer);
      if (timeSyncTimer) clearInterval(timeSyncTimer);
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [animeSlug, episodeNumber, canControl, isHost, roomSlug, sendSync, socket, retryAttempt, fatalError]);

  const retry = useCallback(() => {
    setFatalError(false);
    setPlaybackBlocked(false);
    setSynced(isHost);
    pendingSyncRef.current = null;
    if (onPlaybackErrorRef.current) {
      onPlaybackErrorRef.current(videoRef.current?.currentTime || resumeAtSec || 0);
    }
    setRetryAttempt((attempt) => attempt + 1);
  }, [isHost, resumeAtSec]);

  const scheduleGuestUiHide = useCallback(() => {
    if (guestUiHideTimerRef.current) clearTimeout(guestUiHideTimerRef.current);
    guestUiHideTimerRef.current = setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) {
        setGuestUiVisible(false);
      }
    }, GUEST_UI_HIDE_MS);
  }, []);

  const showGuestUi = useCallback(() => {
    setGuestUiVisible(true);
    scheduleGuestUiHide();
  }, [scheduleGuestUiHide]);

  const handleGuestSurfaceClick = useCallback(() => {
    if (canControl) return;
    if (guestUiVisible && guestPlaying) {
      if (guestUiHideTimerRef.current) clearTimeout(guestUiHideTimerRef.current);
      setGuestUiVisible(false);
    } else {
      showGuestUi();
    }
  }, [canControl, guestUiVisible, guestPlaying, showGuestUi]);

  const handleGuestDoubleClick = useCallback(() => {
    if (canControl) return;
    toggleElementFullscreen(videoContainerRef.current, videoRef.current);
  }, [canControl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const syncVolume = () => {
      setGuestMuted(video.muted);
      setGuestVolume(Math.round((video.volume || 0) * 100));
      if (!video.muted && video.volume > 0) {
        setAudioUnlocked(true);
      }
    };
    const syncTime = () => {
      setGuestCurrentTime(Number.isFinite(video.currentTime) ? video.currentTime : 0);
      setGuestDuration(Number.isFinite(video.duration) ? video.duration : 0);
    };
    const syncFullscreen = () => {
      setGuestFullscreen(isDocumentFullscreen(video));
    };

    video.addEventListener("volumechange", syncVolume);
    video.addEventListener("loadedmetadata", syncVolume);
    video.addEventListener("loadedmetadata", syncTime);
    video.addEventListener("timeupdate", syncTime);
    video.addEventListener("durationchange", syncTime);
    video.addEventListener("webkitbeginfullscreen", syncFullscreen);
    video.addEventListener("webkitendfullscreen", syncFullscreen);
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("webkitfullscreenchange", syncFullscreen);
    syncVolume();
    syncTime();

    return () => {
      video.removeEventListener("volumechange", syncVolume);
      video.removeEventListener("loadedmetadata", syncVolume);
      video.removeEventListener("loadedmetadata", syncTime);
      video.removeEventListener("timeupdate", syncTime);
      video.removeEventListener("durationchange", syncTime);
      video.removeEventListener("webkitbeginfullscreen", syncFullscreen);
      video.removeEventListener("webkitendfullscreen", syncFullscreen);
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("webkitfullscreenchange", syncFullscreen);
      if (guestUiHideTimerRef.current) clearTimeout(guestUiHideTimerRef.current);
    };
  }, [retryAttempt, fatalError]);

  useEffect(() => {
    if (canControl) return;
    if (!guestPlaying) {
      if (guestUiHideTimerRef.current) clearTimeout(guestUiHideTimerRef.current);
      setGuestUiVisible(true);
    } else {
      scheduleGuestUiHide();
    }
  }, [canControl, guestPlaying, scheduleGuestUiHide]);

  const progressPercent =
    guestDuration > 0 ? Math.min(100, (guestCurrentTime / guestDuration) * 100) : 0;

  if (fatalError) {
    return (
      <div
        className="flex aspect-video w-full max-h-[70dvh] flex-col items-center justify-center gap-3 bg-black px-4 text-center"
        role="alert"
      >
        <p className="text-body-sm text-mist">
          A reprodução sincronizada foi interrompida.
        </p>
        <button type="button" onClick={retry} className="btn-ghost min-h-11">
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div
      ref={videoContainerRef}
      className={`watch-party-player relative w-full bg-black${!canControl ? " watch-party-guest" : ""}`}
      onPointerMove={!canControl ? showGuestUi : undefined}
      onPointerLeave={
        !canControl
          ? () => {
              if (guestPlaying) setGuestUiVisible(false);
            }
          : undefined
      }
      onDoubleClick={!canControl ? handleGuestDoubleClick : undefined}
    >
      <video
        ref={videoRef}
        controls={canControl}
        muted={!audioUnlocked}
        playsInline
        preload="metadata"
        poster={safePoster}
        aria-label={
          animeTitle && episodeNumber != null
            ? `${animeTitle} — Episódio ${episodeNumber}`
            : "Player de vídeo"
        }
        className="watch-party-media block aspect-video w-full max-h-[70dvh] bg-black object-contain lg:max-h-[min(70dvh,calc(100dvh-17rem))]"
        onClick={!canControl ? handleGuestSurfaceClick : undefined}
      />

      {!audioUnlocked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAudioUnlocked(true);
            const video = videoRef.current;
            if (video) {
              video.muted = false;
              setGuestMuted(false);
            }
          }}
          aria-label="Ativar áudio do player"
          className="absolute top-2 left-2 z-20 inline-flex min-h-11 items-center gap-2 rounded border border-ice/50 bg-black/85 px-3 py-2 text-caption font-medium text-snow motion-safe:transition-colors hover:border-ice hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          <MutedIcon />
          Ativar áudio
        </button>
      )}

      {!isHost && playbackBlocked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const video = videoRef.current;
            if (!video) return;
            video
              .play()
              .then(() => {
                setPlaybackBlocked(false);
                socket?.emit("requestSync", { slug: roomSlug });
              })
              .catch(() => {});
          }}
          className="absolute inset-0 z-20 m-auto h-fit w-fit max-w-[90%] rounded-md border border-ice/60 bg-black/85 px-4 py-3 text-body-sm font-medium text-snow shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          Toque para ativar a reprodução sincronizada
        </button>
      )}

      {!canControl && (
        <div
          className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-2 pt-8 pb-1.5 motion-safe:transition-opacity motion-safe:duration-200 sm:px-3 sm:pb-2 ${
            guestUiVisible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Read-only timeline showing sync position */}
          <div
            className="mb-1 h-1 w-full overflow-hidden rounded-full bg-white/25"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-ice"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex items-center gap-0.5 sm:gap-2">
            <button
              type="button"
              aria-label="Sincronizar reprodução com o host"
              onClick={() => {
                socket?.emit("requestSync", { slug: roomSlug });
                showGuestUi();
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              <SyncIcon />
            </button>

            <button
              type="button"
              aria-label={guestMuted ? "Ativar som" : "Silenciar"}
              onClick={() => {
                const video = videoRef.current;
                if (!video) return;
                const nextMuted = !video.muted;
                video.muted = nextMuted;
                if (!nextMuted) setAudioUnlocked(true);
                showGuestUi();
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              {guestMuted ? <MutedIcon /> : <VolumeIcon />}
            </button>

            <div className="flex min-h-11 items-center">
              <input
                type="range"
                min={0}
                max={100}
                value={guestMuted ? 0 : guestVolume}
                onChange={(e) => {
                  const video = videoRef.current;
                  if (!video) return;
                  const volume = Number(e.target.value) / 100;
                  video.volume = volume;
                  if (volume === 0) {
                    video.muted = true;
                  } else {
                    video.muted = false;
                    setAudioUnlocked(true);
                  }
                  showGuestUi();
                }}
                className="guest-volume w-14 sm:w-24"
                aria-label="Volume"
              />
            </div>

            <span className="ml-1 font-mono text-[11px] text-snow/90 tabular-nums sm:text-caption">
              {formatPlaybackTime(guestCurrentTime)}
              {guestDuration > 0 && (
                <span className="hidden sm:inline">
                  {` / ${formatPlaybackTime(guestDuration)}`}
                </span>
              )}
            </span>

            <span className="flex-1" />

            <button
              type="button"
              aria-label={guestFullscreen ? "Sair da tela cheia" : "Tela cheia"}
              onClick={() => {
                toggleElementFullscreen(videoContainerRef.current, videoRef.current);
                showGuestUi();
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-snow motion-safe:transition-colors hover:bg-white/10 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              {guestFullscreen ? <FullscreenExitIcon /> : <FullscreenEnterIcon />}
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute top-2 right-2 z-20 flex items-center gap-2 rounded bg-black/75 px-2 py-1 text-caption">
        <span className={`h-2 w-2 rounded-full ${synced ? "bg-ice" : "bg-signal"}`} />
        <span className="text-mist">
          {isHost
            ? "Host"
            : controlLocked
              ? synced
                ? "Sincronizado · Travado"
                : "Sincronizando..."
              : synced
                ? "Sincronizado · Livre"
                : "Sincronizando..."}
        </span>
      </div>
    </div>
  );
}

function SyncIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

function VolumeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function MutedIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  );
}

function FullscreenEnterIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

function FullscreenExitIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 3v3a2 2 0 0 1-2 2H3" />
      <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
      <path d="M3 16h3a2 2 0 0 1 2 2v3" />
      <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

export default SyncedVideoPlayer;

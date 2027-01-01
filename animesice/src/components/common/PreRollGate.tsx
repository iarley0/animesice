"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchVastPreroll,
  setLastPrerollAt,
  type ResolvedVastPreroll,
} from "@/lib/vast-preroll";

export type PrerollStatus = "loading" | "playing" | "done";

export interface PreRollGateProps {
  vastUrl: string;
  skipAfterSec: number;
  timeoutMs: number;
  cooldownMin: number;
  isMobile: boolean;
  episodeKey: string;
  onAdDone: () => void;
  onAdStatusChange?: (status: PrerollStatus) => void;
}

export function PreRollGate({
  vastUrl,
  skipAfterSec,
  timeoutMs,
  isMobile,
  episodeKey,
  onAdDone,
  onAdStatusChange,
}: PreRollGateProps) {
  const [ad, setAd] = useState<ResolvedVastPreroll | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil(skipAfterSec)),
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adRef = useRef<ResolvedVastPreroll | null>(null);
  const finishedRef = useRef(false);
  const impressedRef = useRef(false);
  const onAdDoneRef = useRef(onAdDone);
  const onAdStatusChangeRef = useRef(onAdStatusChange);

  useEffect(() => {
    onAdDoneRef.current = onAdDone;
  }, [onAdDone]);

  useEffect(() => {
    onAdStatusChangeRef.current = onAdStatusChange;
  }, [onAdStatusChange]);

  const finishAd = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const video = videoRef.current;
    if (video) {
      video.pause();
    }
    onAdStatusChangeRef.current?.("done");
    onAdDoneRef.current();
  }, []);

  useEffect(() => {
    finishedRef.current = false;
    impressedRef.current = false;
    adRef.current = null;
    setAd(null);
    setPlaying(false);
    setMuted(false);
    setSecondsLeft(Math.max(0, Math.ceil(skipAfterSec)));
    onAdStatusChangeRef.current?.("loading");

    const ac = new AbortController();

    void fetchVastPreroll({
      vastUrl,
      timeoutMs,
      skipAfterSec,
      isMobile,
      signal: ac.signal,
    }).then((resolved) => {
      if (ac.signal.aborted || finishedRef.current) return;
      if (!resolved) {
        finishAd();
        return;
      }
      adRef.current = resolved;
      setSecondsLeft(Math.max(0, Math.ceil(resolved.skipAfterSec)));
      setAd(resolved);
    });

    return () => {
      ac.abort();
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [episodeKey, vastUrl, timeoutMs, skipAfterSec, isMobile, finishAd]);

  useEffect(() => {
    if (!ad) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    const tryAutoplay = async () => {
      try {
        video.muted = false;
        await video.play();
        if (!cancelled) setMuted(false);
      } catch {
        if (cancelled) return;
        try {
          video.muted = true;
          setMuted(true);
          await video.play();
        } catch {
          if (!cancelled) finishAd();
        }
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        ad.tracker.setDuration(video.duration);
      }
    };

    const onPlaying = () => {
      if (cancelled || finishedRef.current) return;
      setPlaying(true);
      if (!impressedRef.current) {
        impressedRef.current = true;
        setLastPrerollAt(Date.now());
        try {
          ad.tracker.trackImpression();
        } catch {
          // ignore tracking failures
        }
        onAdStatusChangeRef.current?.("playing");
      }
    };

    const onTimeUpdate = () => {
      if (cancelled || finishedRef.current) return;
      try {
        ad.tracker.setProgress(video.currentTime);
      } catch {
        // ignore tracking failures
      }
      const remaining = Math.max(
        0,
        Math.ceil(ad.skipAfterSec - video.currentTime),
      );
      setSecondsLeft((prev) => (prev === remaining ? prev : remaining));
    };

    const onEnded = () => {
      if (cancelled || finishedRef.current) return;
      try {
        ad.tracker.complete();
      } catch {
        // ignore tracking failures
      }
      finishAd();
    };

    const onError = () => {
      if (cancelled || finishedRef.current) return;
      finishAd();
    };

    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);

    void tryAutoplay();

    return () => {
      cancelled = true;
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
    };
  }, [ad, finishAd]);

  const handleUnmute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setMuted(false);
    try {
      adRef.current?.tracker.setMuted(false);
    } catch {
      // ignore tracking failures
    }
    if (video.paused) {
      void video.play().catch(() => {});
    }
  }, []);

  const handleSkip = useCallback(() => {
    if (secondsLeft > 0) return;
    try {
      adRef.current?.tracker.skip();
    } catch {
      // ignore tracking failures
    }
    finishAd();
  }, [secondsLeft, finishAd]);

  const handleClickThrough = useCallback(() => {
    try {
      adRef.current?.tracker.click();
    } catch {
      // ignore tracking failures
    }
  }, []);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-md bg-ink"
      data-testid="preroll-gate"
      aria-label="Anúncio em exibição"
    >
      {ad ? (
        <>
          <video
            ref={videoRef}
            src={ad.mediaUrl}
            playsInline
            preload="auto"
            className="h-full w-full bg-black object-contain"
          />

          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/75 via-black/30 to-transparent p-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-ink/85 px-2.5 py-1 font-mono text-caption text-snow backdrop-blur-sm">
              Anúncio
            </span>

            {ad.clickThroughUrl && (
              <a
                href={ad.clickThroughUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={handleClickThrough}
                aria-label="Abrir site do anunciante em nova aba"
                className="pointer-events-auto inline-flex min-h-9 cursor-pointer items-center rounded-md border border-white/20 bg-ink/85 px-3 font-mono text-caption text-snow backdrop-blur-sm transition-colors motion-reduce:transition-none hover:border-ice/60 hover:text-ice active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                Saiba mais
              </a>
            )}
          </div>

          {!playing && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/40">
              <span
                className="h-6 w-6 animate-spin rounded-full border-2 border-ice border-t-transparent motion-reduce:animate-none"
                aria-hidden="true"
              />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3">
            {muted ? (
              <button
                type="button"
                onClick={handleUnmute}
                aria-label="Ativar som do anúncio"
                className="pointer-events-auto inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-white/20 bg-ink/90 px-3 font-mono text-caption font-medium text-snow shadow-lg backdrop-blur-sm transition-colors motion-reduce:transition-none hover:border-ice/60 hover:text-ice active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                Ativar som
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              disabled={secondsLeft > 0}
              onClick={handleSkip}
              aria-label={
                secondsLeft > 0
                  ? `Pular anúncio em ${secondsLeft} segundos`
                  : "Pular anúncio"
              }
              className={`pointer-events-auto inline-flex min-h-10 items-center rounded-md border px-4 font-mono text-caption font-semibold shadow-lg backdrop-blur-sm transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                secondsLeft > 0
                  ? "cursor-not-allowed border-white/15 bg-ink/80 text-mist opacity-85"
                  : "cursor-pointer border-ice/60 bg-ink/95 text-snow hover:border-ice hover:bg-ice/15 hover:text-ice active:scale-[0.98]"
              }`}
            >
              {secondsLeft > 0 ? `Pular em ${secondsLeft}s` : "Pular anúncio"}
            </button>
          </div>
        </>
      ) : (
        <div
          className="flex items-center gap-3 rounded-full bg-ink/80 px-4 py-2 backdrop-blur-sm"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-ice border-t-transparent motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span className="font-mono text-caption text-snow">
            Preparando reprodução…
          </span>
        </div>
      )}
    </div>
  );
}

export default PreRollGate;

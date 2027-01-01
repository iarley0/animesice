"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/runtime/link";
import Image from "@/runtime/image";
import dynamic from "@/runtime/dynamic";
import { api, ApiError, type StreamSource } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useVipStatus } from "@/features/vip/useVipStatus";
import { getLocalEpisodeProgress } from "@/lib/local-watch-history";
import { safeImageSrc } from "@/lib/url";
import { resolveAsyncSource } from "@/lib/resolve-async-source";
import {
  fetchPublicMonetizationSettings,
  isMobileDevice,
} from "@/lib/monetization";
import {
  DEFAULT_COOLDOWN_MIN,
  DEFAULT_SKIP_AFTER_SEC,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_VAST_URL,
  addPreconnectHint,
  isIframeSource,
  shouldRunPreroll,
} from "@/lib/vast-preroll";
import type { Episode, Anime } from "@/types";
import { CommentSection } from "@/features/social/comments";
import { CreateRoomButton } from "@/components/common/CreateRoomButton";
import { FOCUSABLE } from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";

const ISSUE_REPORT_REASONS = [
  { value: "VIDEO_NOT_LOADING", label: "Vídeo não carrega" },
  { value: "WRONG_AUDIO_SUBTITLE", label: "Áudio/Legenda errada" },
  { value: "WRONG_EPISODE", label: "Episódio incorreto" },
] as const;

const MAX_SOURCE_CHIPS = 5;

const VideoPlayer = dynamic(
  () => import("@/components/common/VideoPlayer").then((m) => m.VideoPlayer),
  { ssr: false, loading: () => null },
);

const PreRollGate = dynamic(
  () => import("@/components/common/PreRollGate").then((m) => m.PreRollGate),
  { ssr: false, loading: () => null },
);

interface WatchClientProps {
  slug: string;
  number: number;
  initialEpisode: Episode & { anime: Anime };
  /** Source já resolvido via SSR pre-fetch — renderiza instantaneamente. */
  initialSource?:
    | {
        src: string;
        embedUrl?: string;
        thumbnailUrl?: string;
        availableSources?: StreamSource["availableSources"];
        selectedSourceId?: string | null;
      }
    | {
        jobId: string;
        availableSources?: StreamSource["availableSources"];
        selectedSourceId?: string | null;
      }
    | null;
}

const CINEMA_STORAGE_KEY = "animesice:watch:cinema";
const LIGHTS_OFF_STORAGE_KEY = "animesice:watch:lights-off";

function readWatchBool(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function writeWatchBool(key: string, value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "true" : "false");
  } catch {
    /* ignore storage errors */
  }
}

export function WatchClient({
  slug,
  number,
  initialEpisode,
  initialSource: initialSourceProp,
}: WatchClientProps) {
  const { user } = useAuth();
  const { hasAdFree } = useVipStatus();
  const { toast } = useToast();
  const episode = initialEpisode;
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodesStatus, setEpisodesStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [episodesRetry, setEpisodesRetry] = useState(0);
  const [watchedEpisodes, setWatchedEpisodes] = useState<Set<number>>(
    () => new Set(),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [adjacent, setAdjacent] = useState<{
    previous: number | null;
    next: number | null;
  } | null>(null);
  const [source, setSource] = useState<StreamSource | null>(null);
  const [availableSources, setAvailableSources] = useState(
    initialSourceProp?.availableSources ?? [],
  );
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
    initialSourceProp?.selectedSourceId ?? null,
  );
  const [sourceError, setSourceError] = useState<string | null>(null);
  // `true` faz o shell 16:9 fazer parte do HTML inicial, antes da hidratação.
  const [loadingSource, setLoadingSource] = useState(true);
  const loadSourceId = useRef(0);
  const recoveryAttempts = useRef(0);
  const resumeAt = useRef(0);
  const getStartAt = useCallback(() => resumeAt.current, []);
  const asyncAbortRef = useRef<AbortController | null>(null);
  // Episódios já aquecidos nesta visita — evita repetir a requisição.
  const warmedEpisodes = useRef(new Set<number>());
  const [playbackStarted, setPlaybackStarted] = useState(false);
  const episodeKey = `${slug}:${number}`;
  const [prerollState, setPrerollState] = useState<
    "checking" | "active" | "done"
  >("checking");
  const [prerollConfig, setPrerollConfig] = useState<{
    vastUrl: string;
    skipAfterSec: number;
    timeoutMs: number;
    cooldownMin: number;
    isMobile: boolean;
  } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const mobileDialogRef = useRef<HTMLDivElement | null>(null);
  const drawerToggleRef = useRef<HTMLButtonElement | null>(null);
  const prevDrawerOpenRef = useRef(false);
  const cinemaModeRef = useRef(cinemaMode);
  const lightsOffRef = useRef(lightsOff);

  useEffect(() => {
    cinemaModeRef.current = cinemaMode;
  }, [cinemaMode]);

  useEffect(() => {
    lightsOffRef.current = lightsOff;
  }, [lightsOff]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    setWatchedEpisodes(new Set());
  }, [slug]);

  useEffect(() => {
    setCinemaMode(readWatchBool(CINEMA_STORAGE_KEY));
    setLightsOff(readWatchBool(LIGHTS_OFF_STORAGE_KEY));
  }, []);

  const toggleCinemaMode = useCallback(() => {
    const next = !cinemaModeRef.current;
    cinemaModeRef.current = next;
    writeWatchBool(CINEMA_STORAGE_KEY, next);
    setCinemaMode(next);
  }, []);

  const toggleLightsOff = useCallback(() => {
    const next = !lightsOffRef.current;
    lightsOffRef.current = next;
    writeWatchBool(LIGHTS_OFF_STORAGE_KEY, next);
    setLightsOff(next);
  }, []);

  const handleEpisodeCompleted = useCallback((epNum: number) => {
    setWatchedEpisodes((prev) => {
      if (prev.has(epNum)) return prev;
      const next = new Set(prev);
      next.add(epNum);
      return next;
    });
  }, []);

  const handleTimeUpdate = useCallback((currentTime: number) => {
    resumeAt.current = currentTime;
    if (currentTime > 0) setPlaybackStarted(true);
  }, []);

  const mobileSheetOpen = drawerOpen && !isDesktop;

  useEffect(() => {
    if (prevDrawerOpenRef.current && !drawerOpen && isDesktop) {
      drawerToggleRef.current?.focus();
    }
    prevDrawerOpenRef.current = drawerOpen;
  }, [drawerOpen, isDesktop]);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = mobileDialogRef.current;
    const timer = window.setTimeout(() => {
      dialog?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    }, 20);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [mobileSheetOpen]);

  useEffect(() => {
    if (!drawerOpen && !lightsOff) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else if (lightsOff) {
          lightsOffRef.current = false;
          setLightsOff(false);
          writeWatchBool(LIGHTS_OFF_STORAGE_KEY, false);
        }
        return;
      }
      if (event.key === "Tab" && mobileSheetOpen && mobileDialogRef.current) {
        const focusable = Array.from(
          mobileDialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.hasAttribute("disabled") &&
            !element.closest("[hidden], [inert], [aria-hidden='true']") &&
            element.getClientRects().length > 0,
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (!active || !mobileDialogRef.current.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey) {
          if (active === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, lightsOff, mobileSheetOpen]);

  useEffect(() => {
    let cancelled = false;
    setEpisodes([]);
    setEpisodesStatus("loading");
    api
      .getEpisodes(slug)
      .then((list) => {
        if (cancelled) return;
        const sorted = [...list].sort((a, b) => a.number - b.number);
        const seen = new Set<number>();
        const unique: Episode[] = [];
        for (const ep of sorted) {
          if (seen.has(ep.number)) continue;
          seen.add(ep.number);
          unique.push(ep);
        }
        setEpisodes(unique);
        setEpisodesStatus("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setEpisodes([]);
          setEpisodesStatus("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, episodesRetry]);

  useEffect(() => {
    if (episodesStatus === "loading") {
      setAdjacent(null);
      return;
    }
    if (episodesStatus === "error") {
      setAdjacent({ previous: null, next: null });
      return;
    }
    const numbers = episodes.map((ep) => ep.number);
    setAdjacent({
      previous: numbers.filter((value) => value < number).at(-1) ?? null,
      next: numbers.find((value) => value > number) ?? null,
    });
  }, [episodes, episodesStatus, number]);

  /**
   * Tenta extração assíncrona com SSE (primário) e fallback para polling.
   *
   * Prioridade de resolução:
   * 1. initialSource (SSR pre-fetch) — se já é StreamSource, renderiza direto
   * 2. sessionStorage cache — hit = instantâneo
   * 3. SSE + polling via resolveAsyncSource (src compartilhado com RoomPage)
   */
  const loadSourceAsync = useCallback(
    async (forceRefresh = false, sourceId?: string | null) => {
      const id = ++loadSourceId.current;
      asyncAbortRef.current?.abort();
      const ac = new AbortController();
      asyncAbortRef.current = ac;
      setLoadingSource(true);
      setSourceError(null);
      setSource(null);

      // 1. Source vindo de SSR pre-fetch — renderiza imediatamente
      if (
        !forceRefresh &&
        initialSourceProp &&
        "src" in initialSourceProp &&
        !sourceId &&
        id === loadSourceId.current
      ) {
        setSource(initialSourceProp as StreamSource);
        setAvailableSources(initialSourceProp.availableSources ?? []);
        api._sourceCache.set(slug, number, initialSourceProp as StreamSource);
        setLoadingSource(false);
        return;
      }

      try {
        // 2. Check client-side cache (sessionStorage, 5m TTL)
        const cached = forceRefresh
          ? null
          : api._sourceCache.get(slug, number, sourceId);
        if (cached && id === loadSourceId.current) {
          setSource(cached);
          if (cached.availableSources)
            setAvailableSources(cached.availableSources);
          setLoadingSource(false);
          return;
        }

        // Preserve a job started by the SSR fallback. Re-requesting the
        // endpoint here can enqueue a duplicate extraction when the backend
        // has not yet deduplicated the original job.
        const res =
          !forceRefresh &&
          !sourceId &&
          initialSourceProp &&
          "jobId" in initialSourceProp
            ? initialSourceProp
            : await api.episodeStreamSourceAsync(
                slug,
                number,
                forceRefresh,
                sourceId,
              );
        if (id !== loadSourceId.current) return;
        if ("availableSources" in res && res.availableSources) {
          setAvailableSources(res.availableSources);
        }

        // Source direto (vídeo já existia no cache)
        if ("src" in res) {
          setSource(res as StreamSource);
          if (res.availableSources) setAvailableSources(res.availableSources);
          api._sourceCache.set(slug, number, res as StreamSource, sourceId);
          setLoadingSource(false);
          return;
        }

        // jobId = extração assíncrona em andamento
        if ("jobId" in res) {
          const jobId = (res as { jobId: string }).jobId;
          const result = await resolveAsyncSource(
            slug,
            number,
            jobId,
            ac.signal,
            forceRefresh || Boolean(sourceId),
          );

          if (id !== loadSourceId.current) return;

          if (result.type === "source") {
            setSource(result.source);
            if (result.source.availableSources) {
              setAvailableSources(result.source.availableSources);
            }
            api._sourceCache.set(slug, number, result.source, sourceId);
          } else if (result.type === "failed") {
            setSourceError(result.error);
          } else {
            setSourceError(
              "A extração demorou mais que o esperado. Tente novamente.",
            );
          }
        }
      } catch (e) {
        if (id !== loadSourceId.current) return;
        setSourceError(
          e instanceof ApiError
            ? e.message
            : "Não foi possível obter o vídeo deste episódio.",
        );
      } finally {
        if (id === loadSourceId.current) setLoadingSource(false);
      }
    },
    [slug, number, initialSourceProp],
  );

  const recoverPlayback = useCallback(
    (currentTime: number) => {
      if (recoveryAttempts.current >= 1 || loadingSource) return;
      const failedSourceId =
        selectedSourceId ?? source?.selectedSourceId ?? null;
      const fallback = failedSourceId
        ? availableSources.find((s) => s.id !== failedSourceId)
        : availableSources[0];
      if (!fallback) {
        setSourceError("Não foi possível reproduzir este episódio no momento.");
        return;
      }
      recoveryAttempts.current += 1;
      resumeAt.current = currentTime;
      setSelectedSourceId(fallback.id);
      toast(`Trocando para ${fallback.label}…`, "success");
      void loadSourceAsync(false, fallback.id);
    },
    [
      availableSources,
      loadSourceAsync,
      loadingSource,
      selectedSourceId,
      source,
      toast,
    ],
  );

  const nextAvailableSource = (() => {
    if (availableSources.length < 2) return null;
    const activeId = selectedSourceId ?? source?.selectedSourceId ?? null;
    const currentIndex = activeId
      ? availableSources.findIndex((s) => s.id === activeId)
      : -1;
    const nextIndex = (currentIndex + 1) % availableSources.length;
    return availableSources[nextIndex] ?? null;
  })();

  const handleSelectSource = useCallback(
    (nextSourceId: string | null) => {
      recoveryAttempts.current = 0;
      setSelectedSourceId(nextSourceId);
      void loadSourceAsync(false, nextSourceId);
    },
    [loadSourceAsync],
  );

  const handleSwitchToNextSource = useCallback(() => {
    if (!nextAvailableSource) return;
    if (typeof document !== "undefined") {
      const videoEl = document.querySelector("video");
      if (videoEl && Number.isFinite(videoEl.currentTime)) {
        resumeAt.current = videoEl.currentTime;
      }
    }
    recoveryAttempts.current = 0;
    setSelectedSourceId(nextAvailableSource.id);
    toast(`Trocando para ${nextAvailableSource.label}…`, "success");
    void loadSourceAsync(false, nextAvailableSource.id);
  }, [loadSourceAsync, nextAvailableSource, toast]);

  const handleReportIssue = useCallback(
    async (reason: (typeof ISSUE_REPORT_REASONS)[number]["value"]) => {
      if (!user) {
        setReportError("Faça login para reportar um problema.");
        return;
      }
      setReportSubmitting(true);
      setReportError(null);
      try {
        await api.createReport({
          targetType: "EPISODE",
          targetId: episode.id,
          reason,
        });
        setReportSubmitted(true);
        toast("Problema reportado. Obrigado pelo aviso!", "success");
      } catch (e) {
        setReportError(
          e instanceof ApiError
            ? e.message
            : "Não foi possível enviar o reporte. Tente novamente.",
        );
      } finally {
        setReportSubmitting(false);
      }
    },
    [episode.id, toast, user],
  );

  useEffect(() => {
    setAvailableSources(initialSourceProp?.availableSources ?? []);
    setSelectedSourceId(initialSourceProp?.selectedSourceId ?? null);
  }, [slug, number, initialSourceProp]);

  const handlePrerollDone = useCallback(() => {
    setPrerollState("done");
  }, []);

  useEffect(() => {
    recoveryAttempts.current = 0;
    resumeAt.current = 0;
    setPlaybackStarted(false);
    setReportOpen(false);
    setReportSubmitted(false);
    setReportError(null);
    void loadSourceAsync();
    return () => {
      asyncAbortRef.current?.abort();
    };
  }, [loadSourceAsync, slug, number]);

  useEffect(() => {
    let cancelled = false;
    setPrerollState("checking");
    setPrerollConfig(null);

    const pathname =
      typeof window !== "undefined"
        ? window.location.pathname
        : `/animes/${slug}/${number}`;

    void fetchPublicMonetizationSettings().then((settings) => {
      if (cancelled) return;
      if (!settings || !shouldRunPreroll({ pathname, hasAdFree, settings })) {
        setPrerollState("done");
        return;
      }
      setPrerollConfig({
        vastUrl: settings.exoclickPrerollVastUrl || DEFAULT_VAST_URL,
        skipAfterSec:
          typeof settings.exoclickPrerollSkipAfterSec === "number"
            ? settings.exoclickPrerollSkipAfterSec
            : DEFAULT_SKIP_AFTER_SEC,
        timeoutMs:
          typeof settings.exoclickPrerollTimeoutMs === "number"
            ? settings.exoclickPrerollTimeoutMs
            : DEFAULT_TIMEOUT_MS,
        cooldownMin:
          typeof settings.exoclickPrerollCooldownMin === "number"
            ? settings.exoclickPrerollCooldownMin
            : DEFAULT_COOLDOWN_MIN,
        isMobile: isMobileDevice(),
      });
      setPrerollState("active");
    });

    return () => {
      cancelled = true;
    };
  }, [slug, number, hasAdFree]);

  const sourceIsIframe = isIframeSource(source);
  const prerollBlocking = prerollState !== "done";

  useEffect(() => {
    if (!prerollBlocking || !source || !sourceIsIframe) return;
    const iframeUrl = source.embedUrl ?? source.src;
    if (iframeUrl) {
      addPreconnectHint(iframeUrl);
    }
  }, [prerollBlocking, source, sourceIsIframe]);

  useEffect(() => {
    const hasRoleCookie =
      typeof document !== "undefined" && document.cookie.includes("role=");
    if (!hasRoleCookie) {
      const localEntry = getLocalEpisodeProgress(slug, number);
      if (
        localEntry &&
        !localEntry.completed &&
        localEntry.progress > 0 &&
        resumeAt.current === 0
      ) {
        resumeAt.current = localEntry.progress;
      }
      return;
    }
    let active = true;
    // Retoma de onde o usuário parou de assistir (minutagem salva) sem aguardar
    // o idle callback do AuthProvider para não perder o evento loadedmetadata.
    api
      .getContinueWatching(20)
      .then((items) => {
        const item = items.find(
          (i) => i.anime.slug === slug && i.episode.number === number,
        );
        if (
          active &&
          resumeAt.current === 0 &&
          item &&
          !item.completed &&
          item.progress > 0
        ) {
          resumeAt.current = item.progress;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [slug, number]);

  useEffect(() => {
    if (!user) {
      setWatchedEpisodes(new Set());
      return;
    }
    let active = true;
    // Nota: GET /watch-history retorna os 100 registros mais recentes globalmente
    // (sem filtro por animeSlug no backend).
    api
      .getWatchHistory(1, 100)
      .then((res) => {
        if (!active || !res?.data) return;
        const done = new Set<number>();
        for (const entry of res.data) {
          if (entry.anime?.slug === slug && entry.completed) {
            done.add(entry.episode.number);
          }
        }
        if (done.size > 0) {
          setWatchedEpisodes((prev) => {
            const merged = new Set(prev);
            done.forEach((n) => merged.add(n));
            return merged;
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, slug, number]);

  useEffect(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (navigation) {
      performance.measure("episode:ttfb", {
        start: navigation.startTime,
        end: navigation.responseStart,
      });
    }
    requestAnimationFrame(() => performance.mark("episode:poster-visible"));
  }, []);

  useEffect(() => {
    if (!source) return;
    performance.mark("episode:source-ready");
    requestAnimationFrame(() => performance.mark("episode:player-mounted"));
  }, [source]);

  /**
   * Aquece o próximo episódio enquanto o atual roda. A extração no backend é a
   * parte lenta; enfileirando-a agora, quando o usuário avança (ou o
   * auto-advance dispara) o SSR do próximo episódio já acha a fonte pronta e
   * carrega de imediato. A fonte resolvida também vai para o cache de sessão,
   * que é o caminho usado quando o shell SSR vem sem `initialSource`.
   */
  useEffect(() => {
    const next = adjacent?.next;
    if (!playbackStarted || next == null) return;
    if (warmedEpisodes.current.has(next)) return;
    warmedEpisodes.current.add(next);
    if (api._sourceCache.get(slug, next)) return;
    void api
      .streamSourceAsync(slug, next)
      .then((res) => {
        if ("src" in res) {
          api._sourceCache.set(slug, next, res as StreamSource);
        }
      })
      .catch(() => undefined);
  }, [playbackStarted, adjacent?.next, slug]);

  if (!episode) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">Carregando...</p>
      </div>
    );
  }

  return (
    <div
      className={`mx-auto w-full px-4 py-6 ${
        cinemaMode ? "max-w-[96rem]" : "max-w-shelf"
      }`}
      data-cinema={cinemaMode ? "true" : undefined}
    >
      {lightsOff && (
        <button
          type="button"
          tabIndex={-1}
          onClick={toggleLightsOff}
          aria-label="Sair do modo luzes apagadas"
          className="fixed inset-0 z-[60] cursor-pointer bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ice"
        />
      )}

      <p className="mb-3">
        <Link
          href={`/animes/${slug}`}
          className="text-body-sm text-mist transition-colors hover:text-ice"
        >
          ← Todos os episódios
        </Link>
      </p>

      <h1 className="font-display text-display-lg text-snow">
        {episode.anime.title}
      </h1>
      <p className="mt-1 font-mono text-body-sm font-medium text-ice tabular-nums">
        EP {episode.number}
      </p>

      <div className={`relative mt-4 flex flex-wrap items-center justify-between gap-3 ${lightsOff ? "z-[70]" : ""}`}>
        {availableSources.length > 0 && availableSources.length <= MAX_SOURCE_CHIPS ? (
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Selecionar servidor"
            data-testid="source-chips"
          >
            <span className="font-mono text-caption uppercase tracking-wider text-mist">
              Servidor
            </span>
            <button
              type="button"
              onClick={() => handleSelectSource(null)}
              aria-pressed={selectedSourceId === null}
              className={`min-h-9 cursor-pointer rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                selectedSourceId === null
                  ? "border-ice/60 bg-ice/15 text-ice"
                  : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
              }`}
            >
              Automático
            </button>
            {availableSources.map((server) => {
              const active = selectedSourceId === server.id;
              return (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => handleSelectSource(server.id)}
                  aria-pressed={active}
                  className={`min-h-9 cursor-pointer rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                    active
                      ? "border-ice/60 bg-ice/15 text-ice"
                      : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
                  }`}
                >
                  {server.label}
                </button>
              );
            })}
          </div>
        ) : availableSources.length > MAX_SOURCE_CHIPS ? (
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="episode-stream-source"
              className="font-mono text-caption uppercase tracking-wider text-mist"
            >
              Servidor
            </label>
            <select
              id="episode-stream-source"
              value={selectedSourceId ?? ""}
              onChange={(event) => handleSelectSource(event.target.value || null)}
              className="min-h-11 rounded-md border border-hairline bg-panel px-3 font-sans text-body-sm text-snow outline-none transition-colors focus-visible:border-ice focus-visible:ring-2 focus-visible:ring-ice/40"
            >
              <option value="">Automático</option>
              {availableSources.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleCinemaMode}
            aria-pressed={cinemaMode}
            className={`hidden min-h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice lg:inline-flex ${
              cinemaMode
                ? "border-ice/50 bg-ice/10 text-ice"
                : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
            }`}
          >
            Modo cinema
          </button>
          <button
            type="button"
            onClick={toggleLightsOff}
            aria-pressed={lightsOff}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3 font-mono text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
              lightsOff
                ? "border-ice/50 bg-ice/10 text-ice"
                : "border-hairline bg-panel text-mist hover:border-ice/30 hover:text-snow"
            }`}
          >
            {lightsOff ? "Acender luzes" : "Apagar luzes"}
          </button>
        </div>
      </div>

      <div
        className={`relative mt-3 ${lightsOff ? "z-[70]" : ""} ${
          drawerOpen && isDesktop
            ? "lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-4"
            : ""
        }`}
      >
        <div className="min-w-0">
          {sourceError ? (
            <div
              className="flex aspect-video flex-col items-center justify-center gap-3 rounded-md border border-signal/30 bg-panel px-6 text-center"
              data-testid="episode-player-error"
            >
              <p className="text-body-sm text-signal">{sourceError}</p>
              <button
                type="button"
                className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-ice/40 px-4 font-mono text-caption text-ice transition-colors hover:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                onClick={() => void loadSourceAsync(false, selectedSourceId)}
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <div className="relative">
              {loadingSource || (source && sourceIsIframe && prerollBlocking) ? (
                <EpisodePlayerShell
                  posterUrl={
                    episode.thumbnailUrl
                      ? safeImageSrc(
                          episode.thumbnailUrl,
                          episode.anime.slug,
                          episode.number,
                        )
                      : safeImageSrc(
                          episode.anime.coverImage,
                          episode.anime.slug,
                        )
                  }
                  title={episode.anime.title}
                />
              ) : source ? (
                <VideoPlayer
                  src={source.src}
                  embedUrl={source.embedUrl}
                  posterUrl={
                    source.thumbnailUrl ?? episode.thumbnailUrl ?? undefined
                  }
                  animeSlug={slug}
                  episodeNumber={episode.number}
                  malId={episode.anime.malId}
                  anilistId={episode.anime.anilistId}
                  nextEpisode={adjacent?.next}
                  animeTitle={episode.anime.title}
                  animeCoverImage={episode.anime.coverImage}
                  getStartAt={getStartAt}
                  preloadOnly={prerollBlocking && !sourceIsIframe}
                  onPlaybackError={recoverPlayback}
                  onEpisodeCompleted={handleEpisodeCompleted}
                  onTimeUpdate={handleTimeUpdate}
                />
              ) : (
                <p className="text-body-sm text-mist">
                  Vídeo não disponível para este episódio.
                </p>
              )}
              {prerollState === "active" && prerollConfig && (
                <PreRollGate
                  key={episodeKey}
                  episodeKey={episodeKey}
                  vastUrl={prerollConfig.vastUrl}
                  skipAfterSec={prerollConfig.skipAfterSec}
                  timeoutMs={prerollConfig.timeoutMs}
                  cooldownMin={prerollConfig.cooldownMin}
                  isMobile={prerollConfig.isMobile}
                  onAdDone={handlePrerollDone}
                />
              )}
            </div>
          )}

          {/* Compact episode controls immediately below the player */}
          <EpisodeControlBar
            slug={slug}
            currentNumber={episode.number}
            totalEpisodes={episodes.length}
            episodesStatus={episodesStatus}
            adjacent={adjacent}
            drawerOpen={drawerOpen}
            toggleRef={drawerToggleRef}
            onToggleDrawer={() => setDrawerOpen((open) => !open)}
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-panel px-3 py-2">
            <button
              type="button"
              onClick={() => {
                setReportOpen((open) => !open);
                setReportError(null);
              }}
              aria-expanded={reportOpen}
              className="cursor-pointer font-mono text-caption text-mist transition-colors hover:text-snow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              Reportar problema
            </button>

            {reportSubmitted && !reportOpen && nextAvailableSource && (
              <button
                type="button"
                onClick={handleSwitchToNextSource}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-ice/50 bg-ice/10 px-3 font-mono text-caption text-ice transition-colors hover:bg-ice/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                Testar próxima fonte
              </button>
            )}
          </div>

          {reportOpen && (
            <div
              className="mt-2 rounded-md border border-hairline bg-panel p-3"
              data-testid="episode-report-panel"
            >
              {reportSubmitted ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body-sm text-ice">
                    Reporte enviado para moderação.
                  </p>
                  {nextAvailableSource && (
                    <button
                      type="button"
                      onClick={handleSwitchToNextSource}
                      className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-ice/50 bg-ice/10 px-3 font-mono text-caption text-ice transition-colors hover:bg-ice/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                    >
                      Testar próxima fonte
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-mono text-caption uppercase tracking-wider text-mist">
                    Qual o problema com este episódio?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ISSUE_REPORT_REASONS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        disabled={reportSubmitting}
                        onClick={() => void handleReportIssue(item.value)}
                        className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-hairline bg-ink/40 px-3 font-sans text-body-sm text-snow transition-colors hover:border-signal/50 hover:text-signal disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  {reportError && (
                    <p className="text-caption text-signal">{reportError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desktop collapsible side panel */}
        {drawerOpen && isDesktop && (
          <aside
            aria-label="Lista de episódios"
            data-lenis-prevent
            className="max-h-[32rem] overflow-y-auto overscroll-contain rounded-md border border-hairline bg-panel p-3"
          >
            <EpisodeDrawerList
              slug={slug}
              episodes={episodes}
              status={episodesStatus}
              currentNumber={episode.number}
              watchedEpisodes={watchedEpisodes}
              onRetry={() => setEpisodesRetry((r) => r + 1)}
              onClose={() => setDrawerOpen(false)}
            />
          </aside>
        )}
      </div>

      {/* Mobile bottom sheet */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-[100]">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar painel de episódios"
            className="fixed inset-0 cursor-pointer bg-black/60"
          />
          <div
            ref={mobileDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Lista de episódios"
            data-lenis-prevent
            className="fixed inset-x-0 bottom-0 z-10 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-t-xl border-t border-hairline bg-panel p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl"
          >
            <EpisodeDrawerList
              slug={slug}
              episodes={episodes}
              status={episodesStatus}
              currentNumber={episode.number}
              watchedEpisodes={watchedEpisodes}
              onRetry={() => setEpisodesRetry((r) => r + 1)}
              onClose={() => setDrawerOpen(false)}
              onSelectEpisode={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      <div className={cinemaMode ? "mx-auto max-w-shelf" : ""}>
        <div className="mt-4">
          <CreateRoomButton
            animeSlug={slug}
            animeTitle={episode.anime.title}
            episodeNumber={episode.number}
            variant="ice"
          />
        </div>

        <CommentSection episodeId={episode.id} title="Discussão do episódio" />
      </div>
    </div>
  );
}

function EpisodePlayerShell({
  posterUrl,
  title,
}: {
  posterUrl?: string;
  title: string;
}) {
  return (
    <div
      className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-md border border-hairline bg-panel"
      data-testid="episode-player-shell"
      aria-label={`Preparando vídeo de ${title}`}
    >
      {posterUrl ? (
        <>
          <Image
            src={posterUrl}
            alt=""
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1152px"
            className="object-cover opacity-50 blur-[1px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent" />
        </>
      ) : null}
      <div className="relative flex items-center gap-3 rounded-full bg-ink/70 px-4 py-2 backdrop-blur-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-ice border-t-transparent" />
        <span className="font-mono text-caption text-snow">
          Preparando vídeo…
        </span>
      </div>
    </div>
  );
}

function EpisodeControlBar({
  slug,
  currentNumber,
  totalEpisodes,
  episodesStatus,
  adjacent,
  drawerOpen,
  toggleRef,
  onToggleDrawer,
}: {
  slug: string;
  currentNumber: number;
  totalEpisodes: number;
  episodesStatus: "loading" | "ready" | "error";
  adjacent: { previous: number | null; next: number | null } | null;
  drawerOpen: boolean;
  toggleRef: React.RefObject<HTMLButtonElement | null>;
  onToggleDrawer: () => void;
}) {
  const prefetched = useRef(new Set<number>());

  const prefetchEpisode = useCallback(
    (episodeNumber: number) => {
      if (prefetched.current.has(episodeNumber)) return;
      prefetched.current.add(episodeNumber);
      api
        .streamSourceAsync(slug, episodeNumber)
        .then((res) => {
          if ("src" in res) {
            api._sourceCache.set(slug, episodeNumber, res as StreamSource);
          }
        })
        .catch(() => undefined);
    },
    [slug],
  );

  const isLoading = episodesStatus === "loading" || adjacent === null;
  const isError = episodesStatus === "error";

  return (
    <nav
      aria-label="Navegação de episódios"
      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-panel p-2"
    >
      {adjacent?.previous != null ? (
        <Link
          href={`/animes/${slug}/${adjacent.previous}`}
          onMouseEnter={() => prefetchEpisode(adjacent.previous!)}
          aria-label={`Episódio anterior: EP ${adjacent.previous}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-hairline px-2.5 font-mono text-caption text-snow transition-colors hover:border-ice/50 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice sm:px-3"
        >
          <span aria-hidden="true">‹</span>
          <span>EP {adjacent.previous}</span>
        </Link>
      ) : (
        <span className="inline-flex min-h-11 items-center px-2.5 font-mono text-caption text-mist/50 sm:px-3">
          {isLoading ? "Carregando…" : isError ? "—" : "Início"}
        </span>
      )}

      <button
        ref={toggleRef}
        type="button"
        onClick={onToggleDrawer}
        aria-expanded={drawerOpen}
        aria-label={
          drawerOpen
            ? "Ocultar lista de episódios"
            : "Abrir lista de episódios"
        }
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-ice/40 bg-ice/10 px-2.5 font-mono text-caption font-medium text-ice transition-colors hover:bg-ice/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice sm:px-3"
      >
        <span>
          EP {currentNumber}
          {totalEpisodes > 0 ? ` / ${totalEpisodes}` : ""}
        </span>
        <span aria-hidden="true">{drawerOpen ? "▾" : "▸"}</span>
      </button>

      {adjacent?.next != null ? (
        <Link
          href={`/animes/${slug}/${adjacent.next}`}
          onMouseEnter={() => prefetchEpisode(adjacent.next!)}
          aria-label={`Próximo episódio: EP ${adjacent.next}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-hairline px-2.5 font-mono text-caption text-snow transition-colors hover:border-ice/50 hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice sm:px-3"
        >
          <span>EP {adjacent.next}</span>
          <span aria-hidden="true">›</span>
        </Link>
      ) : (
        <span className="inline-flex min-h-11 items-center px-2.5 font-mono text-caption text-mist/50 sm:px-3">
          {isLoading ? "Carregando…" : isError ? "—" : "Fim"}
        </span>
      )}
    </nav>
  );
}

function EpisodeDrawerList({
  slug,
  episodes,
  status,
  currentNumber,
  watchedEpisodes,
  onRetry,
  onClose,
  onSelectEpisode,
}: {
  slug: string;
  episodes: Episode[];
  status: "loading" | "ready" | "error";
  currentNumber: number;
  watchedEpisodes: Set<number>;
  onRetry: () => void;
  onClose: () => void;
  onSelectEpisode?: () => void;
}) {
  const currentRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest" });
  }, [currentNumber, episodes.length]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-mono text-caption uppercase tracking-wider text-mist">
          Episódios ({episodes.length})
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar lista de episódios"
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border border-hairline text-mist transition-colors hover:border-ice/40 hover:text-snow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          ×
        </button>
      </div>
      {status === "loading" ? (
        <p className="text-body-sm text-mist">Carregando episódios…</p>
      ) : status === "error" ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-body-sm text-signal">
            Não foi possível carregar os episódios.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-ice/40 px-3 font-mono text-caption text-ice transition-colors hover:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            Tentar novamente
          </button>
        </div>
      ) : episodes.length === 0 ? (
        <p className="text-body-sm text-mist">Nenhum episódio encontrado.</p>
      ) : (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-3">
          {episodes.map((ep) => {
            const isCurrent = ep.number === currentNumber;
            const isWatched = watchedEpisodes.has(ep.number);
            return (
              <li key={ep.id}>
                <Link
                  ref={isCurrent ? currentRef : undefined}
                  href={`/animes/${slug}/${ep.number}`}
                  onClick={onSelectEpisode}
                  aria-current={isCurrent ? "page" : undefined}
                  aria-label={`Episódio ${ep.number}${isCurrent ? " (atual)" : ""}${isWatched ? " (assistido)" : ""}`}
                  className={`flex min-h-11 items-center justify-center gap-1 rounded-md border px-2 font-mono text-caption tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                    isCurrent
                      ? "border-ice/70 bg-ice/15 font-semibold text-ice"
                      : isWatched
                        ? "border-ice/25 bg-ice/5 text-mist hover:border-ice/50 hover:text-snow"
                        : "border-hairline bg-ink/40 text-snow hover:border-ice/40 hover:text-ice"
                  }`}
                >
                  <span>{ep.number}</span>
                  {isWatched && !isCurrent && (
                    <span aria-hidden="true" className="text-[10px] text-ice">
                      ✓
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

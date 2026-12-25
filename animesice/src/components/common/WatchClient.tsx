"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/runtime/link";
import Image from "@/runtime/image";
import dynamic from "@/runtime/dynamic";
import { api, ApiError, type StreamSource } from "@/lib/api";
import { safeImageSrc } from "@/lib/url";
import { resolveAsyncSource } from "@/lib/resolve-async-source";
import type { Episode, Anime } from "@/types";
import { CommentSection } from "@/features/social/comments";
import { CreateRoomButton } from "@/components/common/CreateRoomButton";
import { AdSlot } from "@/components/ads/AdSlot";

const VideoPlayer = dynamic(
  () => import("@/components/common/VideoPlayer").then((m) => m.VideoPlayer),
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

export function WatchClient({
  slug,
  number,
  initialEpisode,
  initialSource: initialSourceProp,
}: WatchClientProps) {
  const episode = initialEpisode;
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

  useEffect(() => {
    let cancelled = false;
    setAdjacent(null);
    api
      .getEpisodes(slug)
      .then((episodes) => {
        if (cancelled) return;
        const numbers = [...new Set(episodes.map((ep) => ep.number))].sort(
          (a, b) => a - b,
        );
        setAdjacent({
          previous: numbers.filter((value) => value < number).at(-1) ?? null,
          next: numbers.find((value) => value > number) ?? null,
        });
      })
      .catch(() => {
        if (!cancelled) setAdjacent({ previous: null, next: null });
      });
    return () => {
      cancelled = true;
    };
  }, [slug, number]);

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
        selectedSourceId ??
        source?.selectedSourceId ??
        availableSources[0]?.id ??
        null;
      const fallback = failedSourceId
        ? availableSources.find((s) => s.id !== failedSourceId)
        : undefined;
      if (!fallback) {
        setSourceError("Não foi possível reproduzir este episódio no momento.");
        return;
      }
      recoveryAttempts.current += 1;
      resumeAt.current = currentTime;
      setSelectedSourceId(fallback.id);
      void loadSourceAsync(false, fallback.id);
    },
    [availableSources, loadSourceAsync, loadingSource, selectedSourceId, source],
  );

  useEffect(() => {
    setAvailableSources(initialSourceProp?.availableSources ?? []);
    setSelectedSourceId(initialSourceProp?.selectedSourceId ?? null);
  }, [slug, number, initialSourceProp]);

  useEffect(() => {
    let active = true;
    recoveryAttempts.current = 0;
    resumeAt.current = 0;
    setPlaybackStarted(false);
    // Retoma de onde o usuário parou de assistir (minutagem salva)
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
    void loadSourceAsync();
    return () => {
      active = false;
      asyncAbortRef.current?.abort();
    };
  }, [loadSourceAsync, slug, number]);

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
    return <p className="text-body-sm text-mist">Carregando...</p>;
  }

  return (
    <>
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

      <div className="mt-4">
        {availableSources.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <label
              htmlFor="episode-stream-source"
              className="font-mono text-caption uppercase tracking-wider text-mist"
            >
              Servidor
            </label>
            <select
              id="episode-stream-source"
              value={selectedSourceId ?? ""}
              onChange={(event) => {
                const nextSourceId = event.target.value || null;
                recoveryAttempts.current = 0;
                setSelectedSourceId(nextSourceId);
                void loadSourceAsync(false, nextSourceId);
              }}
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
        )}
        {sourceError ? (
          <div
            className="flex aspect-video flex-col items-center justify-center gap-3 rounded-md border border-signal/30 bg-panel px-6 text-center"
            data-testid="episode-player-error"
          >
            <p className="text-body-sm text-signal">{sourceError}</p>
            <button
              type="button"
              className="rounded-md border border-ice/40 px-4 py-2 font-mono text-caption text-ice transition-colors hover:bg-ice/10"
              onClick={() => void loadSourceAsync(true, selectedSourceId)}
            >
              Tentar novamente
            </button>
          </div>
        ) : loadingSource ? (
          <EpisodePlayerShell
            posterUrl={
              episode.thumbnailUrl
                ? safeImageSrc(
                    episode.thumbnailUrl,
                    episode.anime.slug,
                    episode.number,
                  )
                : safeImageSrc(episode.anime.coverImage, episode.anime.slug)
            }
            title={episode.anime.title}
          />
        ) : source ? (
          <VideoPlayer
            src={source.src}
            embedUrl={source.embedUrl}
            posterUrl={source.thumbnailUrl ?? episode.thumbnailUrl ?? undefined}
            animeSlug={slug}
            episodeNumber={episode.number}
            malId={episode.anime.malId}
            anilistId={episode.anime.anilistId}
            nextEpisode={adjacent?.next}
            animeTitle={episode.anime.title}
            getStartAt={getStartAt}
            onPlaybackError={recoverPlayback}
            onTimeUpdate={(currentTime) => {
              resumeAt.current = currentTime;
              if (!playbackStarted && currentTime > 0) setPlaybackStarted(true);
            }}
          />
        ) : (
          <p className="text-body-sm text-mist">
            Vídeo não disponível para este episódio.
          </p>
        )}
      </div>

      <AdSlot className="mt-4" />

      <CreateRoomButton animeSlug={slug} episodeNumber={episode.number} />

      <CommentSection episodeId={episode.id} title="Discussão do episódio" />

      {/* Navegação de episódios — Peak-End Rule: melhor experiência no fim */}
      <EpisodeNavigation slug={slug} adjacent={adjacent} />
    </>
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

/**
 * EpisodeNavigation — navegação entre episódios com visual atraente.
 * Peak-End Rule: usuários lembram do fim da experiência.
 * Lei de Proximidade: botões agrupados por função (anterior/próximo).
 */
function EpisodeNavigation({
  slug,
  adjacent,
}: {
  slug: string;
  adjacent: { previous: number | null; next: number | null } | null;
}) {
  const prefetched = useRef(new Set<number>());

  /**
   * Prefetch de stream source ao hover: aquece o cache do backend
   * para que a próxima navegação já tenha o vídeo pronto.
   */
  const prefetchEpisode = useCallback(
    (episodeNumber: number) => {
      if (prefetched.current.has(episodeNumber)) return;
      prefetched.current.add(episodeNumber);
      // Fire-and-forget: não bloqueia o UI. Guardar a fonte resolvida deixa o
      // clique instantâneo, em vez de apenas aquecer o backend.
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

  if (adjacent && adjacent.previous === null && adjacent.next === null)
    return null;

  return (
    <div className="reveal mt-6 border-t border-hairline pt-6">
      <h3 className="mb-4 font-mono text-caption uppercase tracking-wider text-mist">
        Navegar entre episódios
      </h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Episódio anterior */}
        {adjacent?.previous != null ? (
          <Link
            href={`/animes/${slug}/${adjacent.previous}`}
            onMouseEnter={() => prefetchEpisode(adjacent.previous!)}
            className="group flex items-center gap-3 rounded-md border border-hairline bg-panel p-3 transition-[border-color,background-color] duration-200 hover:border-ice/40 hover:bg-ice/5"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 text-mist transition-colors group-hover:text-ice"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <div className="min-w-0">
              <p className="font-mono text-caption text-mist">
                Episódio anterior
              </p>
              <p className="truncate font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                EP {adjacent.previous}
              </p>
            </div>
          </Link>
        ) : (
          <div />
        )}

        {/* Próximo episódio */}
        {adjacent === null ? (
          <div className="flex items-center justify-center rounded-md border border-hairline bg-panel p-3">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-ice border-t-transparent" />
            <span className="ml-2 font-mono text-caption text-mist">
              Verificando...
            </span>
          </div>
        ) : adjacent.next != null ? (
          <Link
            href={`/animes/${slug}/${adjacent.next}`}
            onMouseEnter={() => prefetchEpisode(adjacent.next!)}
            className="group flex items-center justify-end gap-3 rounded-md border border-hairline bg-panel p-3 transition-[border-color,background-color] duration-200 hover:border-ice/40 hover:bg-ice/5"
          >
            <div className="min-w-0 text-right">
              <p className="font-mono text-caption text-mist">
                Próximo episódio
              </p>
              <p className="truncate font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                EP {adjacent.next}
              </p>
            </div>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 text-mist transition-colors group-hover:text-ice"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </Link>
        ) : (
          <div className="flex items-center justify-center rounded-md border border-hairline bg-panel p-3">
            <span className="font-mono text-caption text-mist">
              Último episódio
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

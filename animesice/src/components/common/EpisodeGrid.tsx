"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "@/runtime/link";
import type { AnimeWatchHistoryEntry, Episode } from "@/types";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { SpotlightCard } from "@/components/core/SpotlightCard";
import {
  EPISODE_BAND_SIZE,
  buildEpisodeBands,
  findBandIndexForEpisode,
  getEpisodeProgressState,
  sortEpisodes,
  type EpisodeSortOrder,
} from "@/lib/episode-grid";

export function EpisodeGrid({
  slug,
  episodes,
}: {
  slug: string;
  episodes: Episode[];
}) {
  const { user } = useAuth();
  const [historyMap, setHistoryMap] = useState<
    Map<number, AnimeWatchHistoryEntry>
  >(() => new Map());
  const [order, setOrder] = useState<EpisodeSortOrder>("asc");
  const [activeBand, setActiveBand] = useState(0);
  const [jumpQuery, setJumpQuery] = useState("");
  const [jumpError, setJumpError] = useState<string | null>(null);
  const [highlightedEp, setHighlightedEp] = useState<number | null>(null);

  useEffect(() => {
    if (!user || episodes.length === 0) {
      setHistoryMap(new Map());
      return;
    }

    let active = true;
    const ac = new AbortController();
    setHistoryMap(new Map());
    api
      .getAnimeWatchHistory(slug, ac.signal)
      .then((entries) => {
        if (!active || !Array.isArray(entries)) return;
        const next = new Map<number, AnimeWatchHistoryEntry>();
        for (const entry of entries) {
          if (typeof entry?.episodeNumber === "number") {
            next.set(entry.episodeNumber, entry);
          }
        }
        setHistoryMap(next);
      })
      .catch(() => {
        if (active) setHistoryMap(new Map());
      });

    return () => {
      active = false;
      ac.abort();
    };
  }, [user, slug, episodes.length]);

  const orderedEpisodes = useMemo(
    () => sortEpisodes(episodes, order),
    [episodes, order],
  );
  const bands = useMemo(
    () => buildEpisodeBands(orderedEpisodes, EPISODE_BAND_SIZE),
    [orderedEpisodes],
  );
  const showBands = episodes.length > EPISODE_BAND_SIZE;
  const safeBandIndex =
    activeBand >= 0 && activeBand < bands.length ? activeBand : 0;
  const visibleEpisodes = bands[safeBandIndex]?.episodes ?? [];

  function handleOrderChange(nextOrder: EpisodeSortOrder) {
    if (nextOrder === order) return;
    setOrder(nextOrder);
    setActiveBand(0);
    setHighlightedEp(null);
    setJumpError(null);
  }

  function handleJump(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (jumpQuery.trim() === "") {
      setJumpError(null);
      setHighlightedEp(null);
      return;
    }
    const targetBand = findBandIndexForEpisode(bands, jumpQuery);
    if (targetBand === -1) {
      setJumpError("Episódio não encontrado.");
      setHighlightedEp(null);
      return;
    }
    const targetEp = Number.parseInt(jumpQuery.trim(), 10);
    setActiveBand(targetBand);
    setHighlightedEp(targetEp);
    setJumpError(null);
  }

  return (
    <section className="mt-10" aria-labelledby="episodes-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="episodes-heading" className="shelf-label">
          Episódios{" "}
          {episodes.length > 0 && (
            <span className="shelf-label-data">{episodes.length}</span>
          )}
        </h2>

        {episodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={handleJump}
              className="flex items-center gap-1.5"
              role="search"
              aria-label="Buscar episódio por número"
            >
              <label htmlFor="episode-jump-input" className="sr-only">
                Número do episódio
              </label>
              <input
                id="episode-jump-input"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={jumpQuery}
                onChange={(e) => {
                  setJumpQuery(e.target.value);
                  if (jumpError) setJumpError(null);
                }}
                placeholder="Ir para ep."
                className="w-28 border border-hairline bg-panel px-2.5 py-1 font-mono text-caption text-snow placeholder:text-mist focus:border-ice focus:outline-none"
              />
              <button
                type="submit"
                className="border border-hairline bg-panel px-2.5 py-1 font-mono text-caption uppercase tracking-wider text-snow transition-colors hover:border-ice hover:text-ice focus:border-ice focus:outline-none"
              >
                Ir
              </button>
            </form>

            <div
              className="inline-flex items-center border border-hairline bg-panel p-0.5 font-mono text-[11px] uppercase tracking-wider"
              role="group"
              aria-label="Ordenação de episódios"
            >
              <button
                type="button"
                aria-pressed={order === "asc"}
                onClick={() => handleOrderChange("asc")}
                className={`px-2 py-0.5 transition-colors focus:outline-none focus:ring-1 focus:ring-ice ${
                  order === "asc"
                    ? "bg-ice font-medium text-ink"
                    : "text-mist hover:text-ice"
                }`}
              >
                Crescente
              </button>
              <button
                type="button"
                aria-pressed={order === "desc"}
                onClick={() => handleOrderChange("desc")}
                className={`px-2 py-0.5 transition-colors focus:outline-none focus:ring-1 focus:ring-ice ${
                  order === "desc"
                    ? "bg-ice font-medium text-ink"
                    : "text-mist hover:text-ice"
                }`}
              >
                Decrescente
              </button>
            </div>
          </div>
        )}
      </div>

      {jumpError && (
        <p role="status" className="mb-3 font-mono text-caption text-mist">
          {jumpError}
        </p>
      )}

      {episodes.length === 0 ? (
        <p className="text-body-sm text-mist">Sem episódios cadastrados.</p>
      ) : (
        <>
          {showBands && (
            <div
              className="mb-3 flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Faixas de episódios"
            >
              {bands.map((band) => {
                const selected = band.index === safeBandIndex;
                return (
                  <button
                    key={`${order}-${band.index}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveBand(band.index);
                      setJumpError(null);
                    }}
                    className={`border px-2.5 py-1 font-mono text-caption tabular-nums transition-colors focus:outline-none focus:ring-1 focus:ring-ice ${
                      selected
                        ? "border-ice bg-ice font-medium text-ink"
                        : "border-hairline bg-panel text-mist hover:border-ice hover:text-ice"
                    }`}
                  >
                    {band.label}
                  </button>
                );
              })}
            </div>
          )}

          <SpotlightCard radius={140}>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12">
              {visibleEpisodes.map((ep) => {
                const available = ep.videoUrl ?? ep.embedUrl;
                const progress = getEpisodeProgressState(
                  historyMap.get(ep.number),
                );
                const isHighlighted = highlightedEp === ep.number;
                const stateSuffix =
                  progress.status === "completed"
                    ? " — assistido"
                    : progress.status === "in-progress"
                      ? ` — em andamento (${progress.minutesLabel})`
                      : "";
                const availabilitySuffix = available ? "" : " — sem vídeo";

                return (
                  <li key={ep.id}>
                    <Link
                      href={`/animes/${slug}/${ep.number}`}
                      prefetch
                      aria-label={`Episódio ${ep.number}${stateSuffix}${availabilitySuffix}`}
                      title={`Episódio ${ep.number}${stateSuffix}${availabilitySuffix}`}
                      className={`group relative block overflow-hidden border bg-panel px-1 py-2 text-center transition-all hover:border-ice hover:bg-hairline/50 focus:border-ice focus:outline-none ${
                        isHighlighted
                          ? "border-ice ring-1 ring-ice"
                          : progress.status === "completed"
                            ? "border-ice/50 bg-panel/80"
                            : "border-hairline"
                      } ${available ? "" : "opacity-60"}`}
                    >
                      <span
                        className={`font-mono text-body font-medium tabular-nums transition-colors group-hover:text-ice ${
                          progress.status === "completed"
                            ? "text-ice"
                            : "text-mist"
                        }`}
                      >
                        {ep.number}
                      </span>
                      <span className="block font-mono text-caption uppercase tracking-wider text-mist">
                        {progress.status === "completed"
                          ? "visto"
                          : progress.status === "in-progress"
                            ? progress.minutesLabel
                            : "ep"}
                      </span>
                      {progress.status === "in-progress" && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-0.5 bg-hairline"
                        >
                          <span
                            className="block h-full bg-ice"
                            style={{ width: `${progress.percent ?? 20}%` }}
                          />
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </SpotlightCard>
        </>
      )}
    </section>
  );
}

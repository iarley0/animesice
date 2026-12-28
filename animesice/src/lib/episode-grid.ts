import type { AnimeWatchHistoryEntry } from "@/types";

export const EPISODE_BAND_SIZE = 50;

export type EpisodeSortOrder = "asc" | "desc";

export interface EpisodeBand<T extends { number: number }> {
  index: number;
  label: string;
  start: number;
  end: number;
  episodes: T[];
}

export type EpisodeProgressState =
  | { status: "neutral" }
  | { status: "completed" }
  | { status: "in-progress"; percent: number | null; minutesLabel: string };

export function sortEpisodes<T extends { number: number }>(
  episodes: readonly T[],
  order: EpisodeSortOrder,
): T[] {
  const copy = episodes.slice();
  copy.sort((a, b) =>
    order === "asc" ? a.number - b.number : b.number - a.number,
  );
  return copy;
}

export function buildEpisodeBands<T extends { number: number }>(
  episodes: readonly T[],
  bandSize = EPISODE_BAND_SIZE,
): EpisodeBand<T>[] {
  if (episodes.length === 0) return [];
  if (episodes.length <= bandSize) {
    const start = episodes[0].number;
    const end = episodes[episodes.length - 1].number;
    return [
      {
        index: 0,
        label: start === end ? `${start}` : `${start}–${end}`,
        start,
        end,
        episodes: episodes.slice(),
      },
    ];
  }

  const bands: EpisodeBand<T>[] = [];
  for (let i = 0; i < episodes.length; i += bandSize) {
    const slice = episodes.slice(i, i + bandSize);
    const start = slice[0].number;
    const end = slice[slice.length - 1].number;
    bands.push({
      index: bands.length,
      label: start === end ? `${start}` : `${start}–${end}`,
      start,
      end,
      episodes: slice,
    });
  }
  return bands;
}

export function findBandIndexForEpisode<T extends { number: number }>(
  bands: readonly EpisodeBand<T>[],
  rawQuery: string,
): number {
  const trimmed = rawQuery.trim();
  if (!/^\d+$/.test(trimmed)) return -1;
  const target = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(target) || target < 0) return -1;

  for (let i = 0; i < bands.length; i++) {
    if (bands[i].episodes.some((ep) => ep.number === target)) {
      return i;
    }
  }
  return -1;
}

export function getEpisodeProgressState(
  entry: AnimeWatchHistoryEntry | undefined,
): EpisodeProgressState {
  if (!entry) return { status: "neutral" };
  if (entry.completed) return { status: "completed" };
  if (entry.progress > 0) {
    const minutes = Math.floor(entry.progress / 60);
    const minutesLabel = minutes < 1 ? "< 1 min" : `${minutes} min`;
    const percent =
      entry.duration && entry.duration > 0
        ? Math.max(0, Math.min(100, Math.round((entry.progress / entry.duration) * 100)))
        : null;
    return { status: "in-progress", percent, minutesLabel };
  }
  return { status: "neutral" };
}

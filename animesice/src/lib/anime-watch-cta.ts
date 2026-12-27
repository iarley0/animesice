export function formatWatchTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export interface ResolvedWatchCta {
  episodeNumber: number;
  label: string;
}

export function resolveAnimeWatchCta(
  episodeNumbers: number[],
  item: {
    completed: boolean;
    progress: number;
    episode: { number: number };
  } | null | undefined,
): ResolvedWatchCta | null {
  if (episodeNumbers.length === 0) return null;
  const firstEpisode = episodeNumbers[0];
  const fallback: ResolvedWatchCta = {
    episodeNumber: firstEpisode,
    label: `Assistir ep. ${firstEpisode}`,
  };

  if (!item) return fallback;

  if (!item.completed && item.progress > 0) {
    return {
      episodeNumber: item.episode.number,
      label: `Continuar ep. ${item.episode.number} (${formatWatchTime(item.progress)})`,
    };
  }

  if (item.completed) {
    const nextNumber = item.episode.number + 1;
    if (episodeNumbers.includes(nextNumber)) {
      return {
        episodeNumber: nextNumber,
        label: `Assistir ep. ${nextNumber}`,
      };
    }
  }

  return fallback;
}

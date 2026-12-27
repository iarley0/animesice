"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { PrefetchEpisodeLink } from "@/components/common/PrefetchEpisodeLink";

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

export function AnimeWatchCta({
  slug,
  episodeNumbers,
  className = "btn-ice col-span-2",
}: {
  slug: string;
  episodeNumbers: number[];
  className?: string;
}) {
  const { user } = useAuth();
  const [personalized, setPersonalized] = useState<ResolvedWatchCta | null>(null);

  useEffect(() => {
    if (!user || episodeNumbers.length === 0) {
      setPersonalized(null);
      return;
    }

    let active = true;
    const ac = new AbortController();
    api
      .getContinueWatching(20, ac.signal)
      .then((items) => {
        if (!active || !Array.isArray(items)) return;
        const match = items.find((i) => i.anime.slug === slug);
        const resolved = resolveAnimeWatchCta(episodeNumbers, match);
        if (resolved) setPersonalized(resolved);
      })
      .catch(() => {
        if (active) setPersonalized(null);
      });

    return () => {
      active = false;
      ac.abort();
    };
  }, [user, slug, episodeNumbers]);

  if (episodeNumbers.length === 0) return null;

  const firstEpisode = episodeNumbers[0];
  const target = personalized ?? {
    episodeNumber: firstEpisode,
    label: `Assistir ep. ${firstEpisode}`,
  };

  return (
    <PrefetchEpisodeLink
      href={`/animes/${slug}/${target.episodeNumber}`}
      animeSlug={slug}
      episodeNumber={target.episodeNumber}
      prefetch
      className={className}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
        <path d="M3 2l9 5-9 5z" />
      </svg>
      {target.label}
    </PrefetchEpisodeLink>
  );
}

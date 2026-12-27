"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { PrefetchEpisodeLink } from "@/components/common/PrefetchEpisodeLink";
import {
  resolveAnimeWatchCta,
  type ResolvedWatchCta,
} from "@/lib/anime-watch-cta";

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

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { AnimeCard } from "@/components/common/AnimeCard";
import { dedupeConsecutive } from "@/lib/home-shelves";
import type { Anime } from "@/types";

export function RecommendationsRail() {
  const { user, loading } = useAuth();
  const [recommendations, setRecommendations] = useState<Anime[]>([]);
  const [becauseYouWatched, setBecauseYouWatched] = useState<Anime[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user || loaded) return;
    Promise.all([
      api.getRecommendations(18).catch(() => []),
      api.getBecauseYouWatched(12).catch(() => []),
    ]).then(([recs, byw]) => {
      setRecommendations(Array.isArray(recs) ? recs : []);
      setBecauseYouWatched(Array.isArray(byw) ? byw : []);
      setLoaded(true);
    });
  }, [user, loaded]);

  if (loading || !user) return null;
  if (!loaded) return null;
  const { primary: uniqueByw, secondary: uniqueRecs } = dedupeConsecutive(
    becauseYouWatched,
    recommendations,
  );
  if (uniqueRecs.length === 0 && uniqueByw.length === 0) return null;

  return (
    <>
      {uniqueByw.length > 0 && (
        <section className="mb-8" aria-labelledby="rail-because">
          <h2 id="rail-because" className="shelf-label">
            Porque você assistiu{" "}
            <span className="shelf-label-data">{uniqueByw.length}</span>
          </h2>
          <div className="-mx-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
            <div className="flex gap-3 snap-x">
              {uniqueByw.map((anime, i) => (
                <div key={`byw-${anime.id}`} className="w-[140px] shrink-0 snap-start">
                  <AnimeCard anime={anime} priority={i < 3} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {uniqueRecs.length > 0 && (
        <section className="mb-8" aria-labelledby="rail-foryou">
          <h2 id="rail-foryou" className="shelf-label">
            Para você{" "}
            <span className="shelf-label-data">{uniqueRecs.length}</span>
          </h2>
          <div className="-mx-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
            <div className="flex gap-3 snap-x">
              {uniqueRecs.map((anime, i) => (
                <div key={`rec-${anime.id}`} className="w-[140px] shrink-0 snap-start">
                  <AnimeCard anime={anime} priority={i < 3} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

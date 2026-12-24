"use client";

import Link from "@/runtime/link";
import { useEffect, useState } from "react";
import {
  fetchActiveSeason,
  fetchMyLegacy,
  fetchUserLegacy,
  getSeasonLevelFromXp,
  getTierBadgeClass,
  getXpProgressPercent,
  type ActiveSeasonResponse,
  type UserLegacyResponse,
} from "@/lib/seasons-api";

export function ProfileSeasonBadges({
  userId,
  isOwnProfile,
}: {
  userId: string;
  isOwnProfile: boolean;
}) {
  const [active, setActive] = useState<ActiveSeasonResponse | null>(null);
  const [legacy, setLegacy] = useState<UserLegacyResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    setActive(null);
    setLegacy(null);

    if (isOwnProfile) {
      fetchActiveSeason()
        .then((res) => {
          if (mounted) setActive(res);
        })
        .catch(() => {
          // Opcional no hero do perfil.
        });
    }

    const legacyPromise = isOwnProfile
      ? fetchMyLegacy()
      : fetchUserLegacy(userId);

    legacyPromise
      .then((res) => {
        if (mounted) setLegacy(res);
      })
      .catch(() => {
        // Perfil privado (404) ou erro de rede: não exibe seção vazia.
      });

    return () => {
      mounted = false;
    };
  }, [userId, isOwnProfile]);

  const progress = isOwnProfile ? active?.progress : null;
  const season = isOwnProfile ? active?.season : null;
  const badges = legacy?.badges ?? [];

  if (!progress && badges.length === 0) return null;

  const progressPercent = progress ? getXpProgressPercent(progress.xp) : 0;

  return (
    <section
      aria-label="Progresso sazonal e badges de legado"
      className="mt-3 space-y-2.5"
    >
      {season && progress && (
        <div className="max-w-md space-y-1.5 rounded border border-hairline bg-panel/60 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
            <span className="inline-flex items-center gap-2 font-mono uppercase tracking-wider text-snow">
              <span>Nível {progress.level}</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] ${getTierBadgeClass(progress.tier)}`}
              >
                {progress.tier}
              </span>
            </span>
            <Link
              href="/como-ganhar-xp"
              className="font-mono text-[11px] text-ice underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
            >
              Como ganhar XP
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label={`Progresso de XP na temporada ${season.name}`}
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 flex-1 overflow-hidden rounded-full bg-ink/80"
            >
              <div
                className="h-full bg-ice transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-[11px] text-mist">
              {progress.xp} XP · {progressPercent}/100
            </span>
          </div>
        </div>
      )}

      {badges.length > 0 && (
        <ul
          aria-label="Badges de legado"
          className="flex flex-wrap items-center gap-2"
        >
          {badges.slice(0, 6).map((badge) => {
            const derivedLevel = getSeasonLevelFromXp(badge.xpEarned);
            const rankText =
              badge.rankPosition !== null ? ` · #${badge.rankPosition}` : "";
            return (
              <li key={badge.id}>
                <span
                  title={`${badge.season.name} (${badge.season.code}) · Nível ${derivedLevel} · ${badge.xpEarned} XP${rankText}`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider ${getTierBadgeClass(badge.tier)}`}
                >
                  <span aria-hidden="true">◆</span>
                  {badge.badgeName || `${badge.tier} ${badge.season.code}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

"use client";

import Link from "@/runtime/link";
import { useEffect, useState } from "react";
import {
  fetchActiveSeason,
  getTierBadgeClass,
  type ActiveSeasonResponse,
} from "@/lib/seasons-api";

/**
 * Destaque editorial discreto da temporada ativa, posicionado abaixo da dobra
 * principal sem alterar o portal torii nem o CTA primário.
 */
export function SeasonHighlightBanner() {
  const [data, setData] = useState<ActiveSeasonResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchActiveSeason()
      .then((res) => {
        if (active && res?.season) {
          setData(res);
        }
      })
      .catch(() => {
        // Silencioso na landing editorial: não bloqueia nem polui em caso de erro.
      });
    return () => {
      active = false;
    };
  }, []);

  if (!data?.season) return null;

  const { season, progress } = data;
  const endDate = new Date(season.endsAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto mt-10 max-w-4xl px-4 sm:px-6">
      <aside
        aria-labelledby="temporada-destaque-titulo"
        className="rounded-lg border border-hairline bg-ink px-5 py-5 text-left text-snow shadow-lg sm:px-6"
      >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-caption uppercase tracking-widest text-ice">
            Temporada ativa · {season.code}
          </p>
          <h3
            id="temporada-destaque-titulo"
            className="font-display text-lg font-medium text-snow"
          >
            {season.name}
            {season.theme ? (
              <span className="font-normal text-mist"> — {season.theme}</span>
            ) : null}
          </h3>
          <p className="text-body-sm text-mist">
            Acompanhe seu progresso e conquiste badges de legado até {endDate} (UTC).
            {progress ? (
              <>
                {" "}
                Seu nível atual:{" "}
                <strong className="text-snow">Nível {progress.level}</strong>{" "}
                <span
                  className={`ml-1 inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${getTierBadgeClass(progress.tier)}`}
                >
                  {progress.tier}
                </span>
              </>
            ) : null}
          </p>
        </div>

        <Link
          href="/como-ganhar-xp"
          className="inline-flex min-h-11 shrink-0 items-center justify-center border border-ice/40 px-4 py-2 font-mono text-caption uppercase tracking-wider text-ice transition-colors hover:border-ice hover:bg-ice/10 hover:text-snow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none"
        >
          Como ganhar XP
        </Link>
      </div>
      </aside>
    </div>
  );
}

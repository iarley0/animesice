"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "@/runtime/image";
import Link from "@/runtime/link";
import { SectionLabel } from "@/components/common/SectionLabel";
import { blur } from "@/lib/blur";
import {
  CALENDAR_WEEKDAYS,
  DEFAULT_CALENDAR_TZ,
  formatTimezoneLabel,
  getDayEntriesInTimezone,
  getTodayInTimezone,
  resolveUserTimezone,
  type SeasonCalendarData,
} from "@/lib/calendar";
import { safeImageSrc } from "@/lib/url";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

const MAX_ITEMS = 12;

export function AiringTodayStrip({
  calendar,
}: {
  calendar?: SeasonCalendarData | null;
}) {
  const reduceMotion = usePrefersReducedMotion();
  const [timeZone, setTimeZone] = useState<string>(DEFAULT_CALENDAR_TZ);

  useEffect(() => {
    setTimeZone(resolveUserTimezone());
  }, []);

  const today = useMemo(() => getTodayInTimezone(timeZone), [timeZone]);
  const timezoneLabel = useMemo(() => formatTimezoneLabel(timeZone), [timeZone]);
  const entries = useMemo(
    () => getDayEntriesInTimezone(calendar, today, timeZone),
    [calendar, today, timeZone],
  );

  if (!calendar || entries.length === 0) return null;

  const weekdayLabel = CALENDAR_WEEKDAYS[today]?.label ?? "Hoje";
  const visibleEntries = entries.slice(0, MAX_ITEMS);
  const countLabel = `${entries.length} ${entries.length === 1 ? "título" : "títulos"}`;

  return (
    <section aria-labelledby="rail-airing-today" className="mb-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <SectionLabel id="rail-airing-today" className="mb-1">
            Saindo hoje
            <span className="shelf-label-data tabular-nums">
              {weekdayLabel} · {countLabel}
            </span>
          </SectionLabel>
          <p className="font-mono text-caption text-mist">
            Horário local — <span className="text-ice">{timezoneLabel}</span>
          </p>
        </div>
        <Link
          href="/calendario"
          className={`group inline-flex min-h-11 shrink-0 items-center border-b border-ice/50 font-sans text-body-sm text-snow hover:border-ice hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${
            reduceMotion ? "" : "transition-colors"
          }`}
        >
          Ver calendário
          <span
            className={`ml-2 ${reduceMotion ? "" : "transition-transform group-hover:translate-x-1"}`}
            aria-hidden="true"
          >
            →
          </span>
        </Link>
      </div>

      <div
        role="region"
        aria-label="Saindo hoje"
        tabIndex={0}
        className="scrollbar-none -mx-4 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
      >
        <ul className="flex gap-3">
          {visibleEntries.map((anime, index) => {
            const catalogSlug = anime.slug?.trim() || null;
            const href = catalogSlug
              ? `/animes/${encodeURIComponent(catalogSlug)}`
              : "/comunidade/pedidos";
            const cover = safeImageSrc(
              anime.coverImage,
              catalogSlug ?? String(anime.id),
            );

            return (
              <li
                key={`${anime.id}-${anime.time ?? "none"}`}
                className="w-[136px] shrink-0 snap-start sm:w-[148px]"
              >
                <Link
                  href={href}
                  title={
                    catalogSlug
                      ? anime.title
                      : `${anime.title} — em breve (pedir anime)`
                  }
                  className={`group flex min-h-11 flex-col bg-panel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${
                    reduceMotion
                      ? ""
                      : "transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-hairline"
                  }`}
                >
                  <div
                    className="relative overflow-hidden bg-hairline"
                    style={{ aspectRatio: "2 / 3" }}
                  >
                    {cover ? (
                      <Image
                        src={cover}
                        alt={`Capa de ${anime.title}`}
                        fill
                        sizes="(max-width: 640px) 136px, 148px"
                        loading={index < 4 ? "eager" : "lazy"}
                        placeholder="blur"
                        blurDataURL={blur.portrait}
                        className={`object-cover opacity-90 ${
                          reduceMotion
                            ? ""
                            : "transition-opacity duration-300 group-hover:opacity-100"
                        }`}
                        quality={75}
                      />
                    ) : (
                      <div
                        className="absolute inset-0 bg-hairline"
                        aria-hidden="true"
                      />
                    )}
                    {anime.time && (
                      <span className="absolute bottom-1.5 left-1.5 bg-ink/85 px-1.5 py-0.5 font-mono text-caption font-medium text-ice tabular-nums">
                        {anime.time}
                      </span>
                    )}
                    {!catalogSlug && (
                      <span className="absolute right-1.5 top-1.5 rounded border border-hairline bg-ink/85 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-mist">
                        Em breve
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-2">
                    <p
                      className={`line-clamp-2 font-sans text-body-sm font-medium text-snow group-hover:text-ice ${
                        reduceMotion ? "" : "transition-colors"
                      }`}
                    >
                      {anime.title}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

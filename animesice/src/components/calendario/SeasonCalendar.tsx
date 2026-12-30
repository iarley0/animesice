"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Image from "@/runtime/image";
import Link from "@/runtime/link";
import { blur } from "@/lib/blur";
import {
  CALENDAR_WEEKDAYS,
  DEFAULT_CALENDAR_TZ,
  SOURCE_CALENDAR_TZ,
  formatTimezoneLabel,
  getOrderedDaysFromToday,
  getTodayInTimezone,
  regroupCalendarByTimezone,
  resolveUserTimezone,
  type CalendarAnime,
  type CalendarDayGroup,
  type SeasonCalendarData,
} from "@/lib/calendar";
import { isValidRemoteUrl, safeImageSrc } from "@/lib/url";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

export function SeasonCalendar({
  calendar,
}: {
  calendar: SeasonCalendarData | null;
}) {
  const reduceMotion = usePrefersReducedMotion();
  const [timeZone, setTimeZone] = useState<string>(DEFAULT_CALENDAR_TZ);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setTimeZone(resolveUserTimezone());
  }, []);

  const today = useMemo(() => getTodayInTimezone(timeZone), [timeZone]);
  const timezoneLabel = useMemo(() => formatTimezoneLabel(timeZone), [timeZone]);
  const orderedDayIndices = useMemo(
    () => getOrderedDaysFromToday(today),
    [today],
  );
  const groupedByDay = useMemo(
    () => (calendar ? regroupCalendarByTimezone(calendar.byDay, timeZone) : []),
    [calendar, timeZone],
  );
  const orderedDays = useMemo(
    () =>
      orderedDayIndices
        .map((dayIdx) => groupedByDay[dayIdx])
        .filter((group): group is CalendarDayGroup => Boolean(group)),
    [groupedByDay, orderedDayIndices],
  );

  const activeDay = selectedDay ?? today;
  const activeGroup =
    orderedDays.find((group) => group.day === activeDay) ?? orderedDays[0];

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (orderedDays.length === 0) return;
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % orderedDays.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + orderedDays.length) % orderedDays.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = orderedDays.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextDay = orderedDays[nextIndex];
    if (!nextDay) return;
    setSelectedDay(nextDay.day);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div>
      <p className="mb-4 text-caption text-mist">
        Horário local —{" "}
        <span className="font-mono text-ice">{timezoneLabel}</span>
        {timeZone !== SOURCE_CALENDAR_TZ && (
          <span> (convertido de JST / horário do Japão)</span>
        )}
        .
      </p>

      {!calendar ? (
        <p role="status" className="mb-4 text-body-sm text-mist">
          Não foi possível carregar o calendário do MyAnimeList agora.
        </p>
      ) : (
        <>
          <div className="md:hidden">
            <div
              role="tablist"
              aria-label="Dias da semana"
              className="mb-3 flex gap-1.5 overflow-x-auto pb-1"
            >
              {orderedDays.map((group, index) => {
                const isToday = group.day === today;
                const isSelected = activeGroup?.day === group.day;
                const weekday = CALENDAR_WEEKDAYS[group.day];
                const shortLabel = weekday?.short ?? group.label;
                return (
                  <button
                    key={group.day}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`calendar-tab-${group.day}`}
                    aria-selected={isSelected}
                    aria-controls={`calendar-panel-${group.day}`}
                    aria-label={`${group.label}${isToday ? " (Hoje)" : ""}, ${group.animes.length} ${group.animes.length === 1 ? "título" : "títulos"}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setSelectedDay(group.day)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded border px-3 font-mono text-caption focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${
                      reduceMotion ? "" : "transition-colors"
                    } ${
                      isSelected
                        ? "border-ice bg-ice/10 text-ice"
                        : isToday
                          ? "border-ice/50 bg-panel text-ice hover:bg-ice/10"
                          : "border-hairline bg-panel text-mist hover:border-ice/40 hover:text-ice"
                    }`}
                  >
                    <span>{isToday ? "Hoje" : shortLabel}</span>
                    <span className="tabular-nums opacity-80">
                      ({group.animes.length})
                    </span>
                  </button>
                );
              })}
            </div>

            {activeGroup && (
              <div
                role="tabpanel"
                id={`calendar-panel-${activeGroup.day}`}
                aria-labelledby={`calendar-tab-${activeGroup.day}`}
              >
                <DayCard
                  group={activeGroup}
                  isToday={activeGroup.day === today}
                  reduceMotion={reduceMotion}
                />
              </div>
            )}
          </div>

          <div className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
            {orderedDays.map((group) => (
              <DayCard
                key={group.day}
                group={group}
                isToday={group.day === today}
                reduceMotion={reduceMotion}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function DayCard({
  group,
  isToday,
  reduceMotion,
}: {
  group: CalendarDayGroup;
  isToday: boolean;
  reduceMotion: boolean;
}) {
  return (
    <section
      aria-label={isToday ? `${group.label} (Hoje)` : group.label}
      className={`border bg-panel ${
        isToday ? "border-ice ring-1 ring-ice/40" : "border-hairline"
      } ${reduceMotion ? "" : "transition-colors"}`}
    >
      <h3
        className={`flex items-center justify-between border-b px-3 py-2 font-display text-body font-semibold ${
          isToday
            ? "border-ice/40 bg-ice/10 text-ice"
            : "border-hairline text-ice"
        }`}
      >
        <span className="flex items-center gap-2">
          {group.label}
          {isToday && (
            <span className="rounded bg-ice px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink">
              Hoje
            </span>
          )}
        </span>
        <span className="font-sans text-caption text-mist tabular-nums">
          ({group.animes.length})
        </span>
      </h3>

      {group.animes.length === 0 ? (
        <p className="px-3 py-3 text-body-sm text-mist">—</p>
      ) : (
        <ul className="divide-y divide-hairline">
          {group.animes.map((anime) => (
            <li key={`${group.day}-${anime.id}-${anime.time ?? "none"}`}>
              <CalendarAnimeRow anime={anime} reduceMotion={reduceMotion} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CalendarAnimeRow({
  anime,
  reduceMotion,
}: {
  anime: CalendarAnime;
  reduceMotion: boolean;
}) {
  const catalogSlug = anime.slug?.trim() || null;

  if (catalogSlug) {
    return (
      <Link
        href={`/animes/${encodeURIComponent(catalogSlug)}`}
        className={`group flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice ${
          reduceMotion ? "" : "transition-colors"
        }`}
      >
        <PosterThumb anime={anime} />
        <div className="min-w-0 flex-1">
          <p
            className={`line-clamp-1 font-sans text-body-sm font-medium text-mist group-hover:text-ice ${
              reduceMotion ? "" : "transition-colors"
            }`}
          >
            {anime.title}
          </p>
          {anime.time && (
            <p className="font-mono text-caption text-mist tabular-nums">
              {anime.time}
            </p>
          )}
        </div>
      </Link>
    );
  }

  const safeExternalUrl =
    isValidRemoteUrl(anime.url) && /^https?:\/\//i.test(anime.url.trim())
      ? anime.url.trim()
      : null;

  return (
    <div className="flex flex-col gap-1 px-3 py-2">
      <div className="flex items-center gap-2">
        <PosterThumb anime={anime} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="line-clamp-1 flex-1 font-sans text-body-sm font-medium text-mist">
              {anime.title}
            </p>
            <span className="shrink-0 rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-mist">
              Em breve
            </span>
          </div>
          {anime.time && (
            <p className="font-mono text-caption text-mist tabular-nums">
              {anime.time}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-8">
        <Link
          href="/comunidade/pedidos"
          className={`inline-flex min-h-11 items-center px-2 text-caption font-medium text-ice underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${
            reduceMotion ? "" : "transition-colors"
          }`}
        >
          Pedir anime
        </Link>
        {safeExternalUrl && (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir ${anime.title} no MyAnimeList (abre em nova aba)`}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center px-2 font-mono text-caption text-mist underline-offset-2 hover:text-ice hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${
              reduceMotion ? "" : "transition-colors"
            }`}
          >
            MAL ↗
          </a>
        )}
      </div>
    </div>
  );
}

/** Miniatura 2:3 do calendário (@/runtime/image, lazy, dimensões fixas — zero CLS). */
function PosterThumb({
  anime,
}: {
  anime: Pick<CalendarAnime, "id" | "title" | "coverImage" | "slug">;
}) {
  const cover = safeImageSrc(anime.coverImage, anime.slug ?? String(anime.id));
  return cover ? (
    <div className="h-12 w-8 shrink-0 overflow-hidden bg-hairline">
      <Image
        src={cover}
        alt={anime.title}
        width={32}
        height={48}
        sizes="32px"
        loading="lazy"
        placeholder="blur"
        blurDataURL={blur.portrait}
        className="h-full w-full object-cover"
        quality={80}
      />
    </div>
  ) : (
    <div className="h-12 w-8 shrink-0 bg-hairline" />
  );
}

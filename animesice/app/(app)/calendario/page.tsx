import Image from "@/runtime/image";
import Link from "@/runtime/link";
import type { CalendarAnime } from "@/lib/calendar";
import { safeImageSrc } from "@/lib/url";
import { blur } from "@/lib/blur";
import { YearFilter } from "@/components/calendario/YearFilter";
import { PersonalCalendar } from "@/components/calendario/PersonalCalendar";
import { firstParam, type PageProps } from "@/runtime/page";

type CalendarData = {
  season: string;
  year: number;
  byDay: Array<{ day: number; label: string; animes: CalendarAnime[] }>;
};

export default function CalendarioPage({ searchParams, data }: PageProps<{ calendar: CalendarData | null }>) {
  const season = firstParam(searchParams.season) ?? "";
  const year = firstParam(searchParams.year) ?? "";

  const calendar = data.calendar;
  const byDay = calendar?.byDay ?? [];
  const selectedSeason = season || calendar?.season || "";
  const selectedYear = year || (calendar ? String(calendar.year) : "");

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <nav className="mb-4 text-caption text-mist" aria-label="Breadcrumb">
        <ol className="flex items-center gap-1">
          <li><Link href="/inicio" className="hover:text-ice">Início</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ice">Calendário</li>
        </ol>
      </nav>

      <h1 className="shelf-label">
        Calendário{" "}
        <span className="shelf-label-data">
          {byDay.reduce((acc, d) => acc + d.animes.length, 0)} títulos
        </span>
      </h1>

      <PersonalCalendar />

      <h2 className="shelf-label">
        Temporada (MyAnimeList)
      </h2>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {(["WINTER", "SPRING", "SUMMER", "FALL"] as const).map((s) => (
          <Link
            key={s}
            href={`/calendario?season=${s}${selectedYear ? `&year=${selectedYear}` : ""}`}
            className={`btn-ghost ${selectedSeason === s ? "border-ice text-ice" : ""}`}
          >
            {s === "WINTER" ? "Inverno" : s === "SPRING" ? "Primavera" : s === "SUMMER" ? "Verão" : "Outono"}
          </Link>
        ))}

        <span className="ml-auto flex items-center gap-2">
          <span className="font-mono text-caption uppercase tracking-wider text-mist">
            Ano
          </span>
          <YearFilter season={selectedSeason} year={selectedYear} />
        </span>
      </div>

      <p className="mb-4 text-caption text-mist">
        Horários em JST (horário do Japão), conforme o MyAnimeList.
      </p>

      {!calendar && (
        <p role="status" className="mb-4 text-body-sm text-mist">
          Não foi possível carregar o calendário do MyAnimeList agora.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {byDay.map((day) => (
          <section key={day.day} className="border border-hairline bg-panel">
            <h2 className="border-b border-hairline px-3 py-2 font-display text-body font-semibold text-ice">
              {day.label}{" "}
              <span className="font-sans text-caption text-mist">({day.animes.length})</span>
            </h2>
            {day.animes.length === 0 ? (
              <p className="px-3 py-2 text-body-sm text-mist">—</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {day.animes.map((anime) => (
                  <li key={anime.id}>
                    <a
                      href={anime.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir ${anime.title} no MyAnimeList (abre em nova aba)`}
                      className="flex items-center gap-2 px-3 py-2 transition-colors hover:bg-ink"
                    >
                      <PosterThumb anime={anime} />
                      <div className="min-w-0">
                        <p className="line-clamp-1 font-sans text-body-sm font-medium text-mist transition-colors hover:text-ice">
                          {anime.title}
                        </p>
                        {anime.time && (
                          <p className="font-mono text-caption text-mist tabular-nums">
                            {anime.time}
                          </p>
                        )}
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/** Miniatura 2:3 do calendário (@/runtime/image, lazy, dimensões fixas — zero CLS). */
function PosterThumb({ anime }: {
  anime: Pick<CalendarAnime, "id" | "title" | "coverImage">;
}) {
  const cover = safeImageSrc(anime.coverImage, String(anime.id));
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

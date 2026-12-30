import Link from "@/runtime/link";
import type { SeasonCalendarData } from "@/lib/calendar";
import { YearFilter } from "@/components/calendario/YearFilter";
import { PersonalCalendar } from "@/components/calendario/PersonalCalendar";
import { SeasonCalendar } from "@/components/calendario/SeasonCalendar";
import { firstParam, type PageProps } from "@/runtime/page";

export default function CalendarioPage({ searchParams, data }: PageProps<{ calendar: SeasonCalendarData | null }>) {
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

      <SeasonCalendar calendar={calendar} />
    </div>
  );
}

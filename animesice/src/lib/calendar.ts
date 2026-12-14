import { serverFetchJson } from "@/lib/api-server";

export type CalendarAnime = {
  id: number;
  title: string;
  coverImage: string | null;
  url: string;
  time: string | null;
};

type CalendarData = {
  season: string;
  year: number;
  byDay: Array<{ day: number; label: string; animes: CalendarAnime[] }>;
};

export function getCalendar(season = "", year = "") {
  const query = new URLSearchParams();
  if (season) query.set("season", season);
  if (year) query.set("year", year);

  return serverFetchJson<CalendarData>(
    `/anime/calendar/myanimelist?${query.toString()}`,
    { cache: "force-cache", next: { revalidate: 300, tags: ["calendario"] } },
  );
}

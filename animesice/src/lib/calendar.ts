export type CalendarAnime = {
  id: number;
  title: string;
  coverImage: string | null;
  url: string;
  time: string | null;
};

export type CalendarSourceKind = "favorites" | "saved-list" | "owned-list";

export interface CalendarScheduleItem {
  animeId: string;
  slug: string;
  title: string;
  coverImage: string | null;
  status: string;
  dayOfWeek: number;
  time: string | null;
  sourceDayOfWeek: number;
  sourceTime: string | null;
  sources: CalendarSourceKind[];
}

export interface WeeklyCalendarResponse {
  timezone: string;
  sourceTz: string;
  total: number;
  days: Record<number, CalendarScheduleItem[]>;
}

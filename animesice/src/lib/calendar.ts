export type CalendarAnime = {
  id: number;
  title: string;
  coverImage: string | null;
  url: string;
  time: string | null;
  slug?: string | null;
  anilistId?: number | null;
};

export type CalendarDayGroup = {
  day: number;
  label: string;
  animes: CalendarAnime[];
};

export type SeasonCalendarData = {
  season: string;
  year: number;
  byDay: CalendarDayGroup[];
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

export const DEFAULT_CALENDAR_TZ = "America/Sao_Paulo";
export const SOURCE_CALENDAR_TZ = "Asia/Tokyo";

export const CALENDAR_WEEKDAYS = [
  { day: 0, label: "Domingo", short: "Dom" },
  { day: 1, label: "Segunda", short: "Seg" },
  { day: 2, label: "Terça", short: "Ter" },
  { day: 3, label: "Quarta", short: "Qua" },
  { day: 4, label: "Quinta", short: "Qui" },
  { day: 5, label: "Sexta", short: "Sex" },
  { day: 6, label: "Sábado", short: "Sáb" },
] as const;

const WEEKDAY_IDX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const TIMEZONE_CITY_LABELS: Record<string, string> = {
  "America/Sao_Paulo": "Brasília",
  "America/Fortaleza": "Fortaleza",
  "America/Recife": "Recife",
  "America/Bahia": "Salvador",
  "America/Belem": "Belém",
  "America/Manaus": "Manaus",
  "America/Cuiaba": "Cuiabá",
  "America/Porto_Velho": "Porto Velho",
  "America/Boa_Vista": "Boa Vista",
  "America/Rio_Branco": "Rio Branco",
  "America/Noronha": "Fernando de Noronha",
  "America/Campo_Grande": "Campo Grande",
  "America/Maceio": "Maceió",
  "America/Araguaina": "Araguaína",
  "America/Santarem": "Santarém",
  "America/Eirunepe": "Eirunepé",
  "Europe/Lisbon": "Lisboa",
  "Atlantic/Azores": "Açores",
  "Atlantic/Madeira": "Madeira",
  "Asia/Tokyo": "Tóquio",
  "America/New_York": "Nova York",
  "America/Los_Angeles": "Los Angeles",
  "America/Chicago": "Chicago",
  "America/Buenos_Aires": "Buenos Aires",
  "America/Argentina/Buenos_Aires": "Buenos Aires",
  "Europe/London": "Londres",
  "Europe/Madrid": "Madri",
  "Europe/Paris": "Paris",
  UTC: "UTC",
};

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || tz.trim().length === 0) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveUserTimezone(): string {
  if (typeof window === "undefined") return DEFAULT_CALENDAR_TZ;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidIanaTimezone(tz) ? tz : DEFAULT_CALENDAR_TZ;
  } catch {
    return DEFAULT_CALENDAR_TZ;
  }
}

function getSafeTimezone(timeZone: string): string {
  return isValidIanaTimezone(timeZone) ? timeZone : DEFAULT_CALENDAR_TZ;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }
  const hour = map.hour === 24 ? 0 : (map.hour ?? 0);
  const asUtc = Date.UTC(
    map.year ?? 1970,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    hour,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return asUtc - date.getTime();
}

function formatGmtOffset(timeZone: string, now: Date): string {
  const offsetMinutes = Math.round(getTimeZoneOffsetMs(now, timeZone) / 60_000);
  if (offsetMinutes === 0) return "GMT+0";
  const sign = offsetMinutes > 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return minutes === 0
    ? `GMT${sign}${hours}`
    : `GMT${sign}${hours}:${String(minutes).padStart(2, "0")}`;
}

export function formatTimezoneLabel(
  timeZone: string,
  now: Date = new Date(),
): string {
  const safeTz = getSafeTimezone(timeZone);
  const mappedCity = TIMEZONE_CITY_LABELS[safeTz];
  const fallbackCity = safeTz.split("/").pop()?.replace(/_/g, " ") || safeTz;
  const city = mappedCity ?? fallbackCity;
  return `${city} (${formatGmtOffset(safeTz, now)})`;
}

export function getTodayInTimezone(
  timeZone: string,
  now: Date = new Date(),
): number {
  const safeTz = getSafeTimezone(timeZone);
  try {
    const short = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      weekday: "short",
    }).format(now);
    return WEEKDAY_IDX[short] ?? now.getUTCDay();
  } catch {
    return now.getUTCDay();
  }
}

export function convertJstSlot(
  dayOfWeek: number,
  time: string | null,
  targetTz: string,
  now: Date = new Date(),
): { dayOfWeek: number; time: string | null } {
  const normalizedDay = ((Math.trunc(dayOfWeek) % 7) + 7) % 7;
  const safeTargetTz = getSafeTimezone(targetTz);

  if (!time || !/^\d{2}:\d{2}$/.test(time) || safeTargetTz === SOURCE_CALENDAR_TZ) {
    return { dayOfWeek: normalizedDay, time };
  }

  const [hourStr = "", minuteStr = ""] = time.split(":");
  const hour = Number.parseInt(hourStr, 10);
  const minute = Number.parseInt(minuteStr, 10);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return { dayOfWeek: normalizedDay, time };
  }

  // Anchor to Sunday of the current week so DST transitions reflect `now`.
  const sundayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - now.getUTCDay(),
    hour,
    minute,
    0,
  );
  const baseUtcMs = sundayUtcMs + normalizedDay * 86_400_000;
  const sourceOffsetMs = getTimeZoneOffsetMs(
    new Date(baseUtcMs),
    SOURCE_CALENDAR_TZ,
  );
  const instant = new Date(baseUtcMs - sourceOffsetMs);

  const targetFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTargetTz,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = targetFormatter.formatToParts(instant);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const targetHourRaw = parts.find((p) => p.type === "hour")?.value ?? "00";
  const targetHour = targetHourRaw === "24" ? "00" : targetHourRaw;
  const targetMinute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const targetDay = WEEKDAY_IDX[weekday] ?? normalizedDay;

  return {
    dayOfWeek: targetDay,
    time: `${targetHour}:${targetMinute}`,
  };
}

export function regroupCalendarByTimezone(
  byDay: CalendarDayGroup[],
  targetTz: string,
  now: Date = new Date(),
): CalendarDayGroup[] {
  const safeTargetTz = getSafeTimezone(targetTz);
  const grouped: CalendarDayGroup[] = CALENDAR_WEEKDAYS.map(
    ({ day, label }) => ({
      day,
      label,
      animes: [],
    }),
  );

  for (const group of byDay) {
    for (const anime of group.animes) {
      const converted = convertJstSlot(group.day, anime.time, safeTargetTz, now);
      grouped[converted.dayOfWeek]!.animes.push({
        ...anime,
        time: converted.time,
      });
    }
  }

  for (const group of grouped) {
    group.animes.sort((a, b) => {
      const timeCmp = (a.time ?? "99:99").localeCompare(b.time ?? "99:99");
      if (timeCmp !== 0) return timeCmp;
      return a.title.localeCompare(b.title, "pt-BR");
    });
  }

  return grouped;
}

export function getOrderedDaysFromToday(today: number): number[] {
  const start = ((Math.trunc(today) % 7) + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7);
}

export function getDayEntriesInTimezone(
  calendar: SeasonCalendarData | null | undefined,
  dayOfWeek: number,
  targetTz: string,
  now: Date = new Date(),
): CalendarAnime[] {
  if (!calendar || calendar.byDay.length === 0) return [];
  const targetDay = ((Math.trunc(dayOfWeek) % 7) + 7) % 7;
  const grouped = regroupCalendarByTimezone(calendar.byDay, targetTz, now);
  return grouped[targetDay]?.animes ?? [];
}

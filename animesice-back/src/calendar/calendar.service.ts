import { BadRequestException, Injectable } from '@nestjs/common';
import { NON_ADULT_ANIME_FILTERS, shouldExcludeAdult } from '@/common/adult';
import { PrismaService } from '@/prisma/prisma.service';

const DEFAULT_SCHEDULE_TZ = process.env.WT_SCHEDULE_TZ ?? 'America/Sao_Paulo';

const WEEKDAY_IDX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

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
  sources: Array<'favorites' | 'saved-list' | 'owned-list'>;
}

export interface WeeklyCalendarResponse {
  timezone: string;
  sourceTz: string;
  total: number;
  days: Record<number, CalendarScheduleItem[]>;
}

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || tz.trim().length === 0) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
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

export function convertWeeklySlot(
  dayOfWeek: number,
  time: string | null,
  sourceTz: string,
  targetTz: string,
): { dayOfWeek: number; time: string | null } {
  if (!time || !/^\d{2}:\d{2}$/.test(time) || sourceTz === targetTz) {
    return { dayOfWeek, time };
  }
  const [hourStr = '', minuteStr = ''] = time.split(':');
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
    return { dayOfWeek, time };
  }

  // Anchor to the Sunday of the current week so DST transitions reflect today.
  const now = new Date();
  const sundayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - now.getUTCDay(),
    hour,
    minute,
    0,
  );
  const baseUtcMs = sundayUtcMs + dayOfWeek * 86_400_000;
  const sourceOffsetMs = getTimeZoneOffsetMs(new Date(baseUtcMs), sourceTz);
  const instant = new Date(baseUtcMs - sourceOffsetMs);

  const targetFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: targetTz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = targetFormatter.formatToParts(instant);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const targetHourRaw = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const targetHour = targetHourRaw === '24' ? '00' : targetHourRaw;
  const targetMinute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const targetDay = WEEKDAY_IDX[weekday] ?? dayOfWeek;

  return {
    dayOfWeek: targetDay,
    time: `${targetHour}:${targetMinute}`,
  };
}

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyCalendar(
    userId: string,
    timezoneOverride?: string,
  ): Promise<WeeklyCalendarResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });

    const sourceTz = process.env.WT_SCHEDULE_TZ ?? DEFAULT_SCHEDULE_TZ;
    const requestedTz = timezoneOverride?.trim();
    if (requestedTz && !isValidIanaTimezone(requestedTz)) {
      throw new BadRequestException(
        'Fuso horário inválido. Informe um identificador IANA válido.',
      );
    }

    const effectiveTz =
      requestedTz ||
      (user?.timezone && isValidIanaTimezone(user.timezone)
        ? user.timezone
        : sourceTz);

    const [favorites, ownedLists, savedLists] = await Promise.all([
      this.prisma.favorite.findMany({
        where: { userId },
        select: { animeId: true },
      }),
      this.prisma.communityListItem.findMany({
        where: {
          list: {
            OR: [{ ownerId: userId }, { collaborators: { some: { userId } } }],
          },
        },
        select: { animeId: true },
      }),
      this.prisma.communityListItem.findMany({
        where: {
          list: {
            saves: { some: { userId } },
            OR: [
              { isPublic: true },
              { ownerId: userId },
              { collaborators: { some: { userId } } },
            ],
          },
        },
        select: { animeId: true },
      }),
    ]);

    const sourceMap = new Map<
      string,
      Set<'favorites' | 'saved-list' | 'owned-list'>
    >();
    const addSource = (
      animeId: string,
      kind: 'favorites' | 'saved-list' | 'owned-list',
    ) => {
      let set = sourceMap.get(animeId);
      if (!set) {
        set = new Set();
        sourceMap.set(animeId, set);
      }
      set.add(kind);
    };

    for (const f of favorites) addSource(f.animeId, 'favorites');
    for (const o of ownedLists) addSource(o.animeId, 'owned-list');
    for (const s of savedLists) addSource(s.animeId, 'saved-list');

    const animeIds = [...sourceMap.keys()];
    const days: Record<number, CalendarScheduleItem[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    };

    if (animeIds.length === 0) {
      return { timezone: effectiveTz, sourceTz, total: 0, days };
    }

    const schedules = await this.prisma.animeSchedule.findMany({
      where: {
        animeId: { in: animeIds },
        anime: shouldExcludeAdult()
          ? { published: true, AND: NON_ADULT_ANIME_FILTERS }
          : { published: true },
      },
      include: {
        anime: {
          select: {
            id: true,
            slug: true,
            title: true,
            coverImage: true,
            status: true,
          },
        },
      },
    });

    for (const sched of schedules) {
      const converted = convertWeeklySlot(
        sched.dayOfWeek,
        sched.time,
        sourceTz,
        effectiveTz,
      );
      const bucket = days[converted.dayOfWeek];
      if (!bucket) continue;
      bucket.push({
        animeId: sched.anime.id,
        slug: sched.anime.slug,
        title: sched.anime.title,
        coverImage: sched.anime.coverImage,
        status: sched.anime.status,
        dayOfWeek: converted.dayOfWeek,
        time: converted.time,
        sourceDayOfWeek: sched.dayOfWeek,
        sourceTime: sched.time,
        sources: [...(sourceMap.get(sched.animeId) ?? [])],
      });
    }

    for (let d = 0; d <= 6; d++) {
      const bucket = days[d];
      if (!bucket) continue;
      bucket.sort((a, b) => {
        if (!a.time && !b.time) return a.title.localeCompare(b.title);
        if (!a.time) return 1;
        if (!b.time) return -1;
        return a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
      });
    }

    return {
      timezone: effectiveTz,
      sourceTz,
      total: schedules.length,
      days,
    };
  }
}

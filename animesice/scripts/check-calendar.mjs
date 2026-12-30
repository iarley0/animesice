import assert from "node:assert/strict";
import {
  CALENDAR_WEEKDAYS,
  DEFAULT_CALENDAR_TZ,
  SOURCE_CALENDAR_TZ,
  convertJstSlot,
  formatTimezoneLabel,
  getDayEntriesInTimezone,
  getOrderedDaysFromToday,
  getTodayInTimezone,
  isValidIanaTimezone,
  regroupCalendarByTimezone,
  resolveUserTimezone,
} from "../src/lib/calendar.ts";

const WINTER_REF = new Date("2026-01-14T12:00:00Z"); // Wednesday (UTC)
const SUMMER_REF = new Date("2026-07-15T12:00:00Z"); // Wednesday (UTC)

// 1. Constants & weekday labels
assert.equal(DEFAULT_CALENDAR_TZ, "America/Sao_Paulo");
assert.equal(SOURCE_CALENDAR_TZ, "Asia/Tokyo");
assert.equal(CALENDAR_WEEKDAYS.length, 7);
assert.deepEqual(CALENDAR_WEEKDAYS[0], {
  day: 0,
  label: "Domingo",
  short: "Dom",
});
assert.deepEqual(CALENDAR_WEEKDAYS[6], {
  day: 6,
  label: "Sábado",
  short: "Sáb",
});

// 2. Timezone validation & SSR fallback
assert.equal(isValidIanaTimezone("America/Sao_Paulo"), true);
assert.equal(isValidIanaTimezone("Europe/Lisbon"), true);
assert.equal(isValidIanaTimezone("America/New_York"), true);
assert.equal(isValidIanaTimezone("Mars/Olympus"), false);
assert.equal(isValidIanaTimezone(""), false);
assert.equal(isValidIanaTimezone("   "), false);
assert.equal(resolveUserTimezone(), DEFAULT_CALENDAR_TZ);

// 3. Timezone labels
const spLabel = formatTimezoneLabel("America/Sao_Paulo", WINTER_REF);
assert.ok(spLabel.includes("Brasília"), `expected Brasília in ${spLabel}`);
assert.equal(spLabel, "Brasília (GMT-3)");
assert.equal(formatTimezoneLabel("America/Manaus", WINTER_REF), "Manaus (GMT-4)");
assert.equal(formatTimezoneLabel("Europe/Lisbon", WINTER_REF), "Lisboa (GMT+0)");
assert.equal(formatTimezoneLabel("Europe/Lisbon", SUMMER_REF), "Lisboa (GMT+1)");
assert.equal(formatTimezoneLabel("Asia/Tokyo", WINTER_REF), "Tóquio (GMT+9)");
assert.equal(
  formatTimezoneLabel("America/Toronto", WINTER_REF),
  "Toronto (GMT-5)",
);
assert.equal(
  formatTimezoneLabel("Invalid/Zone", WINTER_REF),
  "Brasília (GMT-3)",
);

// 4. JST -> BRT midnight crossings & same-day slots
assert.deepEqual(
  convertJstSlot(0, "00:30", "America/Sao_Paulo", WINTER_REF),
  { dayOfWeek: 6, time: "12:30" },
);
assert.deepEqual(
  convertJstSlot(1, "01:00", "America/Sao_Paulo", WINTER_REF),
  { dayOfWeek: 0, time: "13:00" },
);
assert.deepEqual(
  convertJstSlot(0, "23:30", "America/Sao_Paulo", WINTER_REF),
  { dayOfWeek: 0, time: "11:30" },
);
assert.deepEqual(
  convertJstSlot(3, "18:45", "Asia/Tokyo", WINTER_REF),
  { dayOfWeek: 3, time: "18:45" },
);

// 5. null time keeps original weekday
assert.deepEqual(convertJstSlot(2, null, "America/Sao_Paulo", WINTER_REF), {
  dayOfWeek: 2,
  time: null,
});

// 6. DST transitions (Europe/Lisbon & America/New_York)
assert.deepEqual(convertJstSlot(0, "01:00", "Europe/Lisbon", WINTER_REF), {
  dayOfWeek: 6,
  time: "16:00",
});
assert.deepEqual(convertJstSlot(0, "01:00", "Europe/Lisbon", SUMMER_REF), {
  dayOfWeek: 6,
  time: "17:00",
});
assert.deepEqual(convertJstSlot(0, "00:30", "America/New_York", WINTER_REF), {
  dayOfWeek: 6,
  time: "10:30",
});
assert.deepEqual(convertJstSlot(0, "00:30", "America/New_York", SUMMER_REF), {
  dayOfWeek: 6,
  time: "11:30",
});

// 7. getTodayInTimezone across midnight boundary
assert.equal(
  getTodayInTimezone("America/Sao_Paulo", new Date("2026-01-15T01:30:00Z")),
  3, // Wednesday 22:30 BRT
);
assert.equal(
  getTodayInTimezone("Asia/Tokyo", new Date("2026-01-15T01:30:00Z")),
  4, // Thursday 10:30 JST
);

// 8. regroupCalendarByTimezone sorting & day reassignment
const sampleByDay = [
  {
    day: 0,
    label: "Domingo",
    animes: [
      {
        id: 1,
        title: "Midnight Crossing",
        coverImage: null,
        url: "https://myanimelist.net/anime/1",
        time: "00:30",
        slug: "midnight-crossing",
        anilistId: 101,
      },
      {
        id: 2,
        title: "No Time Sunday",
        coverImage: null,
        url: "https://myanimelist.net/anime/2",
        time: null,
        slug: null,
      },
      {
        id: 3,
        title: "Zeta",
        coverImage: null,
        url: "https://myanimelist.net/anime/3",
        time: "23:30",
        slug: "zeta",
      },
      {
        id: 4,
        title: "Alpha",
        coverImage: null,
        url: "https://myanimelist.net/anime/4",
        time: "23:30",
        slug: "alpha",
      },
    ],
  },
  {
    day: 1,
    label: "Segunda",
    animes: [
      {
        id: 5,
        title: "Early Monday",
        coverImage: null,
        url: "https://myanimelist.net/anime/5",
        time: "01:00",
        slug: "early-monday",
      },
    ],
  },
];

const regrouped = regroupCalendarByTimezone(
  sampleByDay,
  "America/Sao_Paulo",
  WINTER_REF,
);
assert.equal(regrouped.length, 7);
assert.deepEqual(
  regrouped[6].animes.map((a) => ({ id: a.id, time: a.time })),
  [{ id: 1, time: "12:30" }],
);
assert.deepEqual(
  regrouped[0].animes.map((a) => ({ id: a.id, time: a.time })),
  [
    { id: 4, time: "11:30" },
    { id: 3, time: "11:30" },
    { id: 5, time: "13:00" },
    { id: 2, time: null },
  ],
);
assert.equal(regrouped[1].animes.length, 0);

// 9. getOrderedDaysFromToday & getDayEntriesInTimezone
assert.deepEqual(getOrderedDaysFromToday(3), [3, 4, 5, 6, 0, 1, 2]);
assert.deepEqual(getOrderedDaysFromToday(0), [0, 1, 2, 3, 4, 5, 6]);
assert.deepEqual(getOrderedDaysFromToday(6), [6, 0, 1, 2, 3, 4, 5]);
assert.deepEqual(getOrderedDaysFromToday(-1), [6, 0, 1, 2, 3, 4, 5]);

const calendarObj = { season: "WINTER", year: 2026, byDay: sampleByDay };
assert.deepEqual(
  getDayEntriesInTimezone(calendarObj, 6, "America/Sao_Paulo", WINTER_REF).map(
    (a) => a.id,
  ),
  [1],
);
assert.deepEqual(
  getDayEntriesInTimezone(null, 6, "America/Sao_Paulo", WINTER_REF),
  [],
);

console.log("All calendar checks passed successfully!");

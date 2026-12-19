const TIME_ZONE = 'America/Sao_Paulo';
function dateParts(date: Date) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
}
export function dayKey(date = new Date()): string {
  const p = dateParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}
export function formatTimeLabel(date: Date): string {
  const p = dateParts(date);
  return `${p.hour}:${p.minute}`;
}
function saoPauloMidnightUtc(year: number, month: number, day: number): Date {
  const target = Date.UTC(year, month - 1, day);
  let candidate = target;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  for (let i = 0; i < 4; i++) {
    const p = Object.fromEntries(
      formatter
        .formatToParts(new Date(candidate))
        .map(({ type, value }) => [type, value]),
    );
    const represented = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
      Number(p.second),
    );
    const correction = target - represented;
    candidate += correction;
    if (correction === 0) break;
  }
  return new Date(candidate);
}
export function startOfSaoPauloDay(date = new Date()): Date {
  const p = dateParts(date);
  return saoPauloMidnightUtc(Number(p.year), Number(p.month), Number(p.day));
}
export function startOfSaoPauloPeriod(
  date: Date,
  period: 'week' | 'month' | 'year',
): Date {
  const p = dateParts(date);
  const localNoon = new Date(
    Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), 12),
  );
  if (period === 'year') localNoon.setUTCMonth(0, 1);
  else if (period === 'month') localNoon.setUTCDate(1);
  else
    localNoon.setUTCDate(
      localNoon.getUTCDate() - ((localNoon.getUTCDay() + 6) % 7),
    );
  return saoPauloMidnightUtc(
    localNoon.getUTCFullYear(),
    localNoon.getUTCMonth() + 1,
    localNoon.getUTCDate(),
  );
}

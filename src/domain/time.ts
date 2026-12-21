/** Calendar date in Europe/Berlin, formatted as YYYY-MM-DD. */
export type LocalDate = string;
/** Minutes since midnight in Europe/Berlin, e.g. 510 for 08:30. */
export type Minutes = number;
/** Monday = 1 … Sunday = 7 (ISO 8601). */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Parses "HH:mm". Returns null for anything else. */
export function parseTime(text: string): Minutes | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function formatTime(minutes: Minutes): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Midnight UTC of the date. Used for calendar arithmetic only, not as an instant. */
function toUtcMidnight(date: LocalDate): number {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms) || fromUtc(ms) !== date) throw new RangeError(`Invalid date: ${date}`);
  return ms;
}

function fromUtc(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isLocalDate(text: string): boolean {
  try {
    toUtcMidnight(text);
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtc(toUtcMidnight(date) + days * DAY_MS);
}

export function weekdayOf(date: LocalDate): Weekday {
  return (new Date(toUtcMidnight(date)).getUTCDay() || 7) as Weekday;
}

/** The Monday of the week. It also serves as the week id. */
export function mondayOf(date: LocalDate): LocalDate {
  return addDays(date, 1 - weekdayOf(date));
}

const berlinClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Berlin',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/** The Berlin wall clock at the given instant, expressed as if it were UTC. */
function berlinWallClock(instant: number): number {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const { type, value } of berlinClock.formatToParts(instant)) parts[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts;
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

/**
 * Converts a Berlin date and time to an instant (epoch milliseconds),
 * independent of the time zone configured on the device.
 */
export function berlinToInstant(date: LocalDate, minutes: Minutes): number {
  const wallClock = toUtcMidnight(date) + minutes * MINUTE_MS;
  // The second pass corrects the offset near a daylight saving switch.
  const guess = wallClock - (berlinWallClock(wallClock) - wallClock);
  return wallClock - (berlinWallClock(guess) - guess);
}

export function instantToBerlin(instant: number): { date: LocalDate; minutes: Minutes } {
  const wallClock = berlinWallClock(instant);
  return {
    date: fromUtc(wallClock),
    minutes: Math.floor((wallClock - Math.floor(wallClock / DAY_MS) * DAY_MS) / MINUTE_MS),
  };
}

/** Monday of the week after the one containing the given instant. */
export function upcomingWeek(now: number): LocalDate {
  return addDays(mondayOf(instantToBerlin(now).date), 7);
}

/** True once the week's Sunday has passed in Berlin. */
export function isWeekOver(monday: LocalDate, now: number): boolean {
  return instantToBerlin(now).date >= addDays(monday, 7);
}

const WEEKDAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function weekdayName(date: LocalDate): string {
  return WEEKDAY_NAMES[weekdayOf(date) - 1]!;
}

/** "21.12.2026" */
export function formatDate(date: LocalDate): string {
  return date.split('-').reverse().join('.');
}

/** "Montag, 21.12.2026" */
export function formatLongDate(date: LocalDate): string {
  return `${weekdayName(date)}, ${formatDate(date)}`;
}

/** ISO 8601 week number: the week that contains the year's first Thursday is week 1. */
export function weekNumber(date: LocalDate): number {
  const thursday = addDays(mondayOf(date), 3);
  const yearStart = toUtcMidnight(`${thursday.slice(0, 4)}-01-01`);
  return Math.floor((toUtcMidnight(thursday) - yearStart) / (7 * DAY_MS)) + 1;
}

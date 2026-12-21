import { describe, expect, it } from 'vitest';
import {
  addDays, berlinToInstant, formatTime, instantToBerlin, isLocalDate, isWeekOver, mondayOf,
  parseTime, upcomingWeek, weekdayOf,
} from './time';

const utc = (text: string) => Date.parse(text);

it('runs in a foreign time zone, so that device time cannot leak in unnoticed', () => {
  expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(480);
});

describe('times', () => {
  it('parses and formats', () => {
    expect(parseTime('08:30')).toBe(510);
    expect(formatTime(510)).toBe('08:30');
    expect(formatTime(0)).toBe('00:00');
  });
  it.each(['8:30', '24:00', '12:60', '', '08:30 '])('rejects "%s"', (text) => {
    expect(parseTime(text)).toBeNull();
  });
});

describe('dates', () => {
  it('validates strictly', () => {
    expect(isLocalDate('2028-02-29')).toBe(true);
    for (const text of ['2026-02-29', '2026-13-01', '2026-1-1', '21.12.2026', '']) {
      expect(isLocalDate(text), text).toBe(false);
    }
  });
  it('adds days across month, year and daylight saving switches', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-26', -2)).toBe('2026-10-24');
  });
  it('knows weekdays and Mondays', () => {
    expect(weekdayOf('2026-12-21')).toBe(1);
    expect(weekdayOf('2026-12-27')).toBe(7);
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
  });
});

describe('Europe/Berlin', () => {
  it('uses winter and summer time', () => {
    expect(berlinToInstant('2026-01-15', 480)).toBe(utc('2026-01-15T07:00:00Z'));
    expect(berlinToInstant('2026-07-15', 480)).toBe(utc('2026-07-15T06:00:00Z'));
  });
  it('is correct directly around both switches', () => {
    expect(berlinToInstant('2026-03-29', 119)).toBe(utc('2026-03-29T00:59:00Z'));
    expect(berlinToInstant('2026-03-29', 180)).toBe(utc('2026-03-29T01:00:00Z'));
    expect(berlinToInstant('2026-10-25', 119)).toBe(utc('2026-10-24T23:59:00Z'));
    expect(berlinToInstant('2026-10-25', 180)).toBe(utc('2026-10-25T02:00:00Z'));
  });
  it('converts back', () => {
    expect(instantToBerlin(utc('2026-12-31T23:30:00Z'))).toEqual({ date: '2027-01-01', minutes: 30 });
    for (const date of ['2026-03-28', '2026-03-30', '2026-10-24', '2026-10-26']) {
      expect(instantToBerlin(berlinToInstant(date, 885))).toEqual({ date, minutes: 885 });
    }
  });
});

describe('weeks', () => {
  it('finds the upcoming week by the Berlin calendar', () => {
    expect(upcomingWeek(utc('2026-12-18T18:00:00Z'))).toBe('2026-12-21');
    expect(upcomingWeek(utc('2026-12-20T22:59:00Z'))).toBe('2026-12-21');
    expect(upcomingWeek(utc('2026-12-20T23:00:00Z'))).toBe('2026-12-28');
  });
  it('ends a week on Sunday at midnight', () => {
    expect(isWeekOver('2026-12-21', utc('2026-12-27T22:59:59Z'))).toBe(false);
    expect(isWeekOver('2026-12-21', utc('2026-12-27T23:00:00Z'))).toBe(true);
  });
});

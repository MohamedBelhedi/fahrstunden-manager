import * as v from 'valibot';
import type { TimeRange } from '../domain/schedule';
import { addDays, isLocalDate, weekdayOf, type LocalDate } from '../domain/time';

export interface Slot extends TimeRange {
  date: LocalDate;
}

export const WORKING_DAYS = 6;

export const daySchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(WORKING_DAYS - 1));
export const minutesSchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(24 * 60));

/** The week id is the date of its Monday. */
export const weekIdSchema = v.pipe(
  v.string(),
  v.check((text) => isLocalDate(text) && weekdayOf(text) === 1),
);

export function dayOffset(weekId: LocalDate, date: LocalDate): number {
  for (let offset = 0; offset < WORKING_DAYS; offset++) {
    if (addDays(weekId, offset) === date) return offset;
  }
  throw new RangeError(`${date} is not a working day of the week ${weekId}`);
}

export const slotKey = (slot: Slot) => `${slot.date}-${slot.start}-${slot.end}`;

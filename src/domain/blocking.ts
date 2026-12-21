import { overlaps, type DayPlan, type TimeRange } from './schedule';
import { weekdayOf, type LocalDate } from './time';

/** Exams only take place on Wednesday and Thursday. */
export function isExamDay(date: LocalDate): boolean {
  const weekday = weekdayOf(date);
  return weekday === 3 || weekday === 4;
}

/** The clock hours of a working day, cut to its start and end. */
export function hourCells(plan: DayPlan): TimeRange[] {
  const cells: TimeRange[] = [];
  for (let hour = Math.floor(plan.start / 60) * 60; hour < plan.end; hour += 60) {
    cells.push({ start: Math.max(hour, plan.start), end: Math.min(hour + 60, plan.end) });
  }
  return cells;
}

/** Joins ranges that touch or overlap. */
export function mergeRanges(ranges: readonly TimeRange[]): TimeRange[] {
  const merged: TimeRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && (last.end === range.start || overlaps(last, range))) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

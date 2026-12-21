import { describe, expect, it } from 'vitest';
import { hourCells, isExamDay, mergeRanges } from './blocking';
import { createDayPlan, DEFAULT_WORK_SETTINGS } from './schedule';
import { addDays } from './time';

it('allows exams on Wednesday and Thursday only', () => {
  const week = [0, 1, 2, 3, 4, 5, 6].map((offset) => isExamDay(addDays('2026-12-21', offset)));
  expect(week).toEqual([false, false, true, true, false, false, false]);
});

describe('hourCells', () => {
  it('cuts the first and last hour to the working day', () => {
    const cells = hourCells({ ...createDayPlan('2026-12-25', DEFAULT_WORK_SETTINGS)!, start: 510 });
    expect(cells[0]).toEqual({ start: 510, end: 540 });
    expect(cells.at(-1)).toEqual({ start: 1020, end: 1050 });
    expect(mergeRanges(cells)).toEqual([{ start: 510, end: 1050 }]);
  });
});

it('merges touching ranges and keeps gaps', () => {
  const ranges = [{ start: 600, end: 660 }, { start: 480, end: 540 }, { start: 540, end: 600 }, { start: 720, end: 780 }];
  expect(mergeRanges(ranges)).toEqual([{ start: 480, end: 660 }, { start: 720, end: 780 }]);
});

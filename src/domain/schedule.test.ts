import { describe, expect, it } from 'vitest';
import {
  createDayPlan, DEFAULT_WORK_SETTINGS, findAffectedAppointments, findConflicts, freeSlots,
  generateSlots, overlaps, validateDayPlan, type Block, type DayPlan,
} from './schedule';
import { addDays, formatTime, parseTime } from './time';

const MONDAY = '2026-12-21';
const FRIDAY = '2026-12-25';
const SATURDAY = '2026-12-26';
const SUNDAY = '2026-12-27';

const t = (text: string) => parseTime(text)!;
const range = (start: string, end: string) => ({ start: t(start), end: t(end) });
const block = (date: string, start: string, end: string): Block => ({ date, ...range(start, end) });
const lesson = (id: string, date: string, start: string, end: string) => ({ id, ...block(date, start, end) });

function plan(date: string, changes: Partial<DayPlan> = {}): DayPlan {
  return { ...createDayPlan(date, DEFAULT_WORK_SETTINGS)!, ...changes };
}
function starts(day: DayPlan, blocks: Block[] = [], minutes?: number): string {
  return generateSlots(day, blocks, minutes).map((slot) => formatTime(slot.start)).join(', ');
}

describe('generateSlots: table from CLAUDE.md section 6', () => {
  const weekdays = [0, 1, 2, 3].map((offset) => addDays(MONDAY, offset));

  it.each(weekdays)('Monday to Thursday: %s', (date) => {
    expect(starts(plan(date))).toBe('08:00, 09:00, 10:00, 11:00, 12:00, 14:45, 15:45, 16:45');
    expect(starts(plan(date, { start: t('08:30') }))).toBe(
      '08:30, 09:30, 10:30, 11:30, 12:30, 14:45, 15:45, 16:45',
    );
  });
  it('Friday', () => {
    expect(starts(plan(FRIDAY))).toBe('08:00, 09:00, 10:00, 11:00, 12:00, 14:45, 15:45');
    expect(starts(plan(FRIDAY, { start: t('08:30') }))).toBe(
      '08:30, 09:30, 10:30, 11:30, 12:30, 14:45, 15:45',
    );
  });
  it('Saturday', () => {
    expect(starts(plan(SATURDAY))).toBe('08:00, 09:00, 10:00, 11:00, 12:00');
    expect(starts(plan(SATURDAY, { start: t('08:30') }))).toBe('08:30, 09:30, 10:30, 11:30');
  });
  it('Sunday is free', () => {
    expect(createDayPlan(SUNDAY, DEFAULT_WORK_SETTINGS)).toBeNull();
    expect(starts({ ...plan(MONDAY), date: SUNDAY })).toBe('');
  });
});

describe('generateSlots: break and blocks', () => {
  it('continues directly after a moved break', () => {
    expect(starts(plan(MONDAY, { break: range('12:00', '12:30') }))).toBe(
      '08:00, 09:00, 10:00, 11:00, 12:30, 13:30, 14:30, 15:30, 16:30',
    );
  });
  it('continues directly after a block', () => {
    expect(starts(plan(MONDAY), [block(MONDAY, '09:30', '10:15')])).toBe(
      '08:00, 10:15, 11:15, 12:15, 14:45, 15:45, 16:45',
    );
  });
  it('handles overlapping and touching blocks in any order', () => {
    const blocks = [block(MONDAY, '11:00', '12:00'), block(MONDAY, '08:00', '10:00'), block(MONDAY, '09:00', '11:00')];
    expect(starts(plan(MONDAY), blocks)).toBe('12:00, 14:45, 15:45, 16:45');
  });
  it('is empty when the whole day is blocked', () => {
    expect(starts(plan(MONDAY), [block(MONDAY, '08:00', '18:00')])).toBe('');
  });
  it('ignores blocks on other days', () => {
    expect(starts(plan(MONDAY), [block(FRIDAY, '08:00', '18:00')])).toBe(starts(plan(MONDAY)));
  });
  it('supports other lesson lengths and rejects invalid ones', () => {
    expect(starts(plan(SATURDAY), [], 90)).toBe('08:00, 09:30, 11:00');
    for (const minutes of [0, -60, 0.5, NaN]) {
      expect(() => generateSlots(plan(MONDAY), [], minutes)).toThrow(RangeError);
    }
  });
  it('never exceeds the hard limits, even with a manipulated plan', () => {
    for (const [date, limit] of [[FRIDAY, '17:30'], [SATURDAY, '13:00']] as const) {
      for (const start of ['08:00', '08:30']) {
        const slots = generateSlots(plan(date, { start: t(start), end: t('23:00'), break: null }), []);
        expect(Math.max(...slots.map((slot) => slot.end))).toBeLessThanOrEqual(t(limit));
      }
    }
  });
  it('keeps every slot free of conflicts for all block positions', () => {
    for (let start = t('07:00'); start < t('18:00'); start += 15) {
      for (const length of [15, 45, 120, 300]) {
        const blocks = [{ date: MONDAY, start, end: start + length }];
        const slots = generateSlots(plan(MONDAY), blocks).map((slot, id) => ({ id: `${id}`, date: MONDAY, ...slot }));
        for (const slot of slots) expect(findConflicts(slot, plan(MONDAY), blocks, slots)).toEqual([]);
      }
    }
  });
});

describe('createDayPlan and validateDayPlan', () => {
  it('accepts the defaults on every working day', () => {
    for (let offset = 0; offset < 6; offset++) {
      expect(validateDayPlan(plan(addDays(MONDAY, offset)))).toEqual([]);
    }
  });
  it('caps settings that end too late on Friday and Saturday', () => {
    const settings = { ...DEFAULT_WORK_SETTINGS, endFriday: t('19:00'), endSaturday: t('15:00') };
    expect(createDayPlan(FRIDAY, settings)?.end).toBe(t('17:30'));
    expect(createDayPlan(SATURDAY, settings)?.end).toBe(t('13:00'));
  });
  it('reports what is wrong', () => {
    expect(validateDayPlan({ ...plan(MONDAY), date: SUNDAY })).toEqual(['sundayIsFree']);
    expect(validateDayPlan(plan(MONDAY, { start: t('07:00') }))).toEqual(['startNotAllowed']);
    expect(validateDayPlan(plan(SATURDAY, { end: t('08:00') }))).toEqual(['endBeforeStart']);
    expect(validateDayPlan(plan(FRIDAY, { end: t('17:31') }))).toEqual(['endTooLate']);
    expect(validateDayPlan(plan(SATURDAY, { end: t('13:01') }))).toEqual(['endTooLate']);
    expect(validateDayPlan(plan(SATURDAY, { break: range('10:00', '10:30') }))).toEqual(['breakNotAllowed']);
    expect(validateDayPlan(plan(FRIDAY, { break: null }))).toEqual(['breakMissing']);
    expect(validateDayPlan(plan(MONDAY, { break: range('14:00', '14:00') }))).toEqual(['breakInvalid']);
    expect(validateDayPlan(plan(MONDAY, { break: range('17:30', '18:30') }))).toEqual(['breakInvalid']);
  });
});

describe('findConflicts', () => {
  const existing = lesson('a', MONDAY, '09:00', '10:00');
  const check = (start: string, end: string, blocks: Block[] = []) =>
    findConflicts(lesson('b', MONDAY, start, end), plan(MONDAY), blocks, [existing]);

  it('allows neighbours that touch', () => {
    expect(check('08:00', '09:00')).toEqual([]);
    expect(check('10:00', '11:00')).toEqual([]);
  });
  it.each([['08:30', '09:30'], ['09:15', '09:45'], ['08:00', '11:00'], ['09:00', '10:00'], ['09:59', '11:00']])(
    'finds the overlap %s–%s',
    (start, end) => expect(check(start, end)).toEqual(['overlapsAppointment']),
  );
  it('does not collide with itself or with other days', () => {
    expect(findConflicts({ ...existing, end: t('10:30') }, plan(MONDAY), [], [existing])).toEqual([]);
    expect(findConflicts(lesson('b', FRIDAY, '09:00', '10:00'), plan(FRIDAY), [], [existing])).toEqual([]);
  });
  it('finds break, block and working hours', () => {
    expect(check('13:00', '14:00')).toEqual(['break']);
    expect(check('11:00', '12:00', [block(MONDAY, '11:30', '13:00')])).toEqual(['blocked']);
    expect(check('17:30', '18:30')).toEqual(['outsideWorkingHours']);
    expect(check('07:30', '08:30')).toEqual(['outsideWorkingHours']);
    expect(check('12:00', '12:00')).toEqual(['invalidRange']);
  });
  it('rejects Sundays and enforces the hard limits', () => {
    expect(findConflicts(lesson('b', SUNDAY, '09:00', '10:00'), null, [], [])).toEqual(['outsideWorkingHours']);
    const longFriday = plan(FRIDAY, { end: t('20:00') });
    expect(findConflicts(lesson('b', FRIDAY, '17:00', '18:00'), longFriday, [], [])).toEqual(['outsideWorkingHours']);
  });
});

describe('appointments after a change', () => {
  const lessons = [
    lesson('a', MONDAY, '09:00', '10:00'),
    lesson('b', MONDAY, '12:00', '13:00'),
    lesson('c', FRIDAY, '12:00', '13:00'),
  ];
  const ids = (day: DayPlan, blocks: Block[] = []) =>
    findAffectedAppointments(day, blocks, lessons).map((appointment) => appointment.id);

  it('lists only the affected ones', () => {
    expect(ids(plan(MONDAY))).toEqual([]);
    expect(ids(plan(MONDAY, { break: range('12:30', '13:30') }))).toEqual(['b']);
    expect(ids(plan(MONDAY), [block(MONDAY, '08:00', '18:00')])).toEqual(['a', 'b']);
  });
  it('removes taken slots', () => {
    const free = freeSlots(generateSlots(plan(MONDAY), []), MONDAY, [lesson('x', MONDAY, '09:00', '10:30')]);
    expect(free.map((slot) => formatTime(slot.start))).toEqual(['08:00', '11:00', '12:00', '14:45', '15:45', '16:45']);
    expect(free.some((slot) => overlaps(slot, range('09:00', '10:30')))).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { classifyCancellation } from './cancellation';
import { berlinToInstant, HOUR_MS, MINUTE_MS } from './time';

const appointment = { date: '2026-12-22', start: 9 * 60, movedByInstructor: false };
const begin = berlinToInstant(appointment.date, appointment.start);
const before = (hours: number, minutes = 0) => begin - hours * HOUR_MS - minutes * MINUTE_MS;

describe('classifyCancellation', () => {
  it('is free at exactly 24:00 hours and chargeable at 23:59', () => {
    expect(classifyCancellation(appointment, before(24))).toBe('free');
    expect(classifyCancellation(appointment, before(23, 59))).toBe('chargeable');
  });
  it('is no longer possible once the appointment has started', () => {
    expect(classifyCancellation(appointment, before(0, 1))).toBe('chargeable');
    expect(classifyCancellation(appointment, begin)).toBe('tooLate');
    expect(classifyCancellation(appointment, begin + MINUTE_MS)).toBe('tooLate');
  });
  it('is free until the start if the instructor moved the appointment', () => {
    const moved = { ...appointment, movedByInstructor: true };
    expect(classifyCancellation(moved, before(0, 1))).toBe('free');
    expect(classifyCancellation(moved, begin)).toBe('tooLate');
  });
  it.each(['2026-03-30', '2026-10-26'])('uses the Berlin clock after the switch on %s', (date) => {
    const arrival = berlinToInstant(date, 9 * 60) - 24 * HOUR_MS;
    expect(classifyCancellation({ ...appointment, date }, arrival)).toBe('free');
    expect(classifyCancellation({ ...appointment, date }, arrival + MINUTE_MS)).toBe('chargeable');
  });
  it('rejects an invalid arrival time', () => {
    expect(() => classifyCancellation(appointment, NaN)).toThrow(RangeError);
  });
});

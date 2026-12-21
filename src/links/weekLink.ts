import * as v from 'valibot';
import { phoneSchema } from '../data/schema';
import type { TimeRange } from '../domain/schedule';
import { addDays, type LocalDate } from '../domain/time';
import { decodePayload, encodePayload, type LinkResult } from './codec';
import { dayOffset, daySchema, minutesSchema, weekIdSchema, WORKING_DAYS, type Slot } from './slots';

export interface WeekOffer {
  weekId: LocalDate;
  /** Phone number of the instructor, or '' if not set. */
  phone: string;
  maxPerWeek: number;
  freeSlots: Slot[];
  blocks: (Slot & { isExam: boolean })[];
}

const weekSchema = v.object({
  w: weekIdSchema,
  p: phoneSchema,
  m: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(3)),
  /** Per day alternating: minutes since the previous slot ended, length. Repeats compress well. */
  f: v.pipe(v.array(v.pipe(v.array(minutesSchema), v.maxLength(200))), v.length(WORKING_DAYS)),
  /** Day, start, end, 1 for an exam. */
  b: v.pipe(v.array(v.tuple([daySchema, minutesSchema, minutesSchema, v.picklist([0, 1])])), v.maxLength(100)),
});

export function encodeWeek({ weekId, phone, maxPerWeek, freeSlots, blocks }: WeekOffer): string {
  const days: number[][] = Array.from({ length: WORKING_DAYS }, () => []);
  const lastEnd = new Array<number>(WORKING_DAYS).fill(0);
  for (const slot of [...freeSlots].sort((a, b) => a.start - b.start)) {
    const day = dayOffset(weekId, slot.date);
    days[day]!.push(slot.start - lastEnd[day]!, slot.end - slot.start);
    lastEnd[day] = slot.end;
  }
  return encodePayload({
    w: weekId, p: phone, m: maxPerWeek, f: days,
    b: blocks.map((block) => [dayOffset(weekId, block.date), block.start, block.end, block.isExam ? 1 : 0]),
  } satisfies v.InferInput<typeof weekSchema>);
}

export function decodeWeek(payload: string): LinkResult<WeekOffer> {
  const result = decodePayload(payload, weekSchema);
  if (!result.ok) return result;
  const { w: weekId, p: phone, m: maxPerWeek, f, b } = result.value;

  const freeSlots: Slot[] = [];
  for (const [offset, numbers] of f.entries()) {
    if (numbers.length % 2 !== 0) return { ok: false, reason: 'broken' };
    let end = 0;
    for (let i = 0; i < numbers.length; i += 2) {
      const start = end + numbers[i]!;
      end = start + numbers[i + 1]!;
      freeSlots.push({ date: addDays(weekId, offset), start, end });
    }
  }
  const blocks = b.map(([day, start, end, exam]) => ({ date: addDays(weekId, day), start, end, isExam: exam === 1 }));
  const isValid = ({ start, end }: TimeRange) => start < end && end <= 24 * 60;
  if (![...freeSlots, ...blocks].every(isValid)) return { ok: false, reason: 'broken' };
  return { ok: true, value: { weekId, phone, maxPerWeek, freeSlots, blocks } };
}

import * as v from 'valibot';
import { LIMITS } from '../data/schema';
import { cleanName } from '../domain/person';
import { overlaps } from '../domain/schedule';
import { addDays, type LocalDate } from '../domain/time';
import { decodePayload, encodePayload, type LinkResult } from './codec';
import { dayOffset, daySchema, minutesSchema, weekIdSchema, type Slot } from './slots';

export const MAX_WISHES = 3;

export interface SlotRequest {
  id: string;
  weekId: LocalDate;
  firstName: string;
  lastName: string;
  slots: Slot[];
}

export const nameSchema = v.pipe(v.string(), v.maxLength(LIMITS.name * 2), v.transform(cleanName), v.minLength(1), v.maxLength(LIMITS.name));

const requestSchema = v.object({
  i: v.pipe(v.string(), v.uuid()),
  w: weekIdSchema,
  n: v.tuple([nameSchema, nameSchema]),
  /** Day, start, end. A forged fourth slot is rejected here. */
  s: v.pipe(v.array(v.tuple([daySchema, minutesSchema, minutesSchema])), v.minLength(1), v.maxLength(MAX_WISHES)),
});

export function encodeRequest({ id, weekId, firstName, lastName, slots }: SlotRequest): string {
  return encodePayload({
    i: id, w: weekId, n: [firstName, lastName],
    s: slots.map((slot) => [dayOffset(weekId, slot.date), slot.start, slot.end]),
  } satisfies v.InferInput<typeof requestSchema>);
}

export function decodeRequest(payload: string): LinkResult<SlotRequest> {
  const result = decodePayload(payload, requestSchema);
  if (!result.ok) return result;
  const { i: id, w: weekId, n: [firstName, lastName], s } = result.value;
  const slots = s.map(([day, start, end]) => ({ date: addDays(weekId, day), start, end }));
  const isValid = slots.every(
    (slot, index) =>
      slot.start < slot.end &&
      !slots.some((other, otherIndex) => otherIndex > index && other.date === slot.date && overlaps(slot, other)),
  );
  return isValid ? { ok: true, value: { id, weekId, firstName, lastName, slots } } : { ok: false, reason: 'broken' };
}

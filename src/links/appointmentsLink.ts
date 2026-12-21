import * as v from 'valibot';
import { idSchema, phoneSchema } from '../data/schema';
import { isLocalDate } from '../domain/time';
import { decodePayload, encodePayload, type LinkResult } from './codec';
import { nameSchema } from './requestLink';
import { minutesSchema, type Slot } from './slots';

/** More would make the link too long. The next ones by date are kept. */
export const MAX_LINK_APPOINTMENTS = 20;

export interface LinkedAppointment extends Slot {
  id: string;
  /** Moved by the instructor: free to cancel until it starts. */
  movedByInstructor: boolean;
}

export interface StudentAppointments {
  studentId: string;
  firstName: string;
  lastName: string;
  /** Phone number of the instructor, or '' if not set. */
  phone: string;
  appointments: LinkedAppointment[];
}

const appointmentsSchema = v.object({
  s: idSchema,
  n: v.tuple([nameSchema, nameSchema]),
  p: phoneSchema,
  /** Id, date, start, end, 1 if moved by the instructor. */
  a: v.pipe(
    v.array(v.tuple([idSchema, v.pipe(v.string(), v.check(isLocalDate)), minutesSchema, minutesSchema, v.picklist([0, 1])])),
    v.maxLength(MAX_LINK_APPOINTMENTS),
  ),
});

export function encodeAppointments({ studentId, firstName, lastName, phone, appointments }: StudentAppointments): string {
  return encodePayload({
    s: studentId, n: [firstName, lastName], p: phone,
    a: appointments.slice(0, MAX_LINK_APPOINTMENTS).map((a) => [a.id, a.date, a.start, a.end, a.movedByInstructor ? 1 : 0]),
  } satisfies v.InferInput<typeof appointmentsSchema>);
}

export function decodeAppointments(payload: string): LinkResult<StudentAppointments> {
  const result = decodePayload(payload, appointmentsSchema);
  if (!result.ok) return result;
  const { s: studentId, n: [firstName, lastName], p: phone, a } = result.value;
  if (a.some(([, , start, end]) => start >= end)) return { ok: false, reason: 'broken' };
  const appointments = a.map(([id, date, start, end, moved]) => ({ id, date, start, end, movedByInstructor: moved === 1 }));
  return { ok: true, value: { studentId, firstName, lastName, phone, appointments } };
}

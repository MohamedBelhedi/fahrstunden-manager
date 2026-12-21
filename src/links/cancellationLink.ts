import * as v from 'valibot';
import { idSchema } from '../data/schema';
import { decodePayload, encodePayload, type LinkResult } from './codec';

export interface Cancellation {
  id: string;
  studentId: string;
  appointmentId: string;
}

const cancellationSchema = v.object({ i: v.pipe(v.string(), v.uuid()), s: idSchema, a: idSchema });

export function encodeCancellation({ id, studentId, appointmentId }: Cancellation): string {
  return encodePayload({ i: id, s: studentId, a: appointmentId } satisfies v.InferInput<typeof cancellationSchema>);
}

export function decodeCancellation(payload: string): LinkResult<Cancellation> {
  const result = decodePayload(payload, cancellationSchema);
  if (!result.ok) return result;
  const { i: id, s: studentId, a: appointmentId } = result.value;
  return { ok: true, value: { id, studentId, appointmentId } };
}

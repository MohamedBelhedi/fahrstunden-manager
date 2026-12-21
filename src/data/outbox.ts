import { berlinToInstant, mondayOf, type LocalDate } from '../domain/time';
import type { Slot } from '../links/slots';
import type { AppData, OutboxMessage, StoredAppointment } from './schema';
import type { Write } from './steps';

type MessageFields = Pick<OutboxMessage, 'type' | 'studentId'> & Partial<OutboxMessage>;

/** Without a text the message is written from the current plan until it is sent. */
export function newMessage(fields: MessageFields): Write {
  const id = fields.id ?? crypto.randomUUID();
  return {
    store: 'outbox', key: id,
    value: { text: '', createdAt: Date.now(), sentAt: null, weekId: null, appointmentId: null, slot: null, ...fields, id },
  };
}

export const isSameSlot = (a: Slot, b: Slot) => a.date === b.date && a.start === b.start && a.end === b.end;

/** The student knows another start than the plan has now, or was told about a move before. */
export function wasMoved({ announced, date, start, movedByInstructor }: StoredAppointment): boolean {
  return movedByInstructor || (announced !== null && (announced.date !== date || announced.start !== start));
}

export function confirmedInWeek(data: AppData, studentId: string | null, weekId: LocalDate | null): StoredAppointment[] {
  return data.appointments
    .filter((a) => a.status === 'confirmed' && a.studentId === studentId && mondayOf(a.date) === weekId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
}

/**
 * Keeps unsent messages in line with the plan: prepares "changed" for appointments
 * the student already knows and drops messages that no longer make sense.
 */
export function reconcileOutbox(data: AppData, now: number): Write[] {
  const writes: Write[] = [];
  const confirmed = data.appointments.filter((a) => a.status === 'confirmed');
  const isOutdated = ({ announced, ...slot }: StoredAppointment) => announced !== null && !isSameSlot(announced, slot);
  const announcing = new Set<string>();

  for (const message of data.outbox) {
    if (message.sentAt !== null) continue;
    const { type, studentId, weekId, appointmentId } = message;
    let isNeeded = true;
    if (type === 'changed') {
      isNeeded = confirmed.some((a) => a.id === appointmentId && isOutdated(a));
      if (isNeeded && appointmentId) announcing.add(appointmentId);
    } else if (type === 'confirmation') {
      isNeeded = confirmedInWeek(data, studentId, weekId).length > 0;
    } else if (type === 'no_slot') {
      isNeeded = !confirmedInWeek(data, studentId, weekId).some((a) => a.announced === null);
    }
    if (!isNeeded) writes.push({ store: 'outbox', key: message.id, value: null });
  }
  for (const a of confirmed) {
    if (isOutdated(a) && !announcing.has(a.id) && berlinToInstant(a.date, a.start) > now) {
      writes.push(newMessage({ type: 'changed', studentId: a.studentId, appointmentId: a.id }));
    }
  }
  return writes;
}

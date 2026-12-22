import { wasMoved, confirmedInWeek } from '../data/outbox';
import type { AppData, OutboxMessage } from '../data/schema';
import { overlaps } from '../domain/schedule';
import { berlinToInstant, isWeekOver, type LocalDate } from '../domain/time';
import { encodeAppointments, MAX_LINK_APPOINTMENTS } from '../links/appointmentsLink';
import { buildLink, LinkTooLongError } from '../links/codec';
import { encodeWeek } from '../links/weekLink';
import { changedMessage, confirmationMessage, noSlotMessage, slotFreeMessage } from '../messages/messages';
import { buildWeekOffer } from './weekOffer';

/**
 * The message as it should be sent now, or null if it no longer applies.
 * `asOf` is the time that week links state; fix it to compare two versions by content.
 */
export function messageText(data: AppData, message: OutboxMessage, now: number, asOf = now): string | null {
  if (message.text !== '') return message.text;
  try {
    return writeText(data, message, now, asOf);
  } catch (error) {
    if (error instanceof LinkTooLongError) return null;
    throw error;
  }
}

function writeText(
  data: AppData, { type, studentId, weekId, appointmentId, slot }: OutboxMessage, now: number, asOf: number,
): string | null {
  const texts = data.settings.messages;
  const isAhead = ({ date, start }: { date: LocalDate; start: number }) => berlinToInstant(date, start) > now;
  switch (type) {
    case 'confirmation': {
      const slots = confirmedInWeek(data, studentId, weekId).filter(isAhead);
      const link = studentId && appointmentsLink(data, studentId, now);
      return slots.length > 0 && link ? confirmationMessage(texts, slots, link) : null;
    }
    case 'changed': {
      const appointment = data.appointments.find((a) => a.id === appointmentId && a.status === 'confirmed');
      if (!appointment?.announced || !isAhead(appointment)) return null;
      const link = appointmentsLink(data, appointment.studentId, now);
      return link && changedMessage(texts, appointment.announced, appointment, link);
    }
    case 'no_slot':
      return weekId && !isWeekOver(weekId, now) ? noSlotMessage(texts, weekLink(data, weekId, now, asOf)) : null;
    case 'slot_free': {
      if (!weekId || !slot) return null;
      // The link offers whole lessons, so name the one that really became free.
      const free = buildWeekOffer(data, weekId, now).freeSlots.find((f) => f.date === slot.date && overlaps(f, slot));
      return free ? slotFreeMessage(texts, free, weekLink(data, weekId, now, asOf)) : null;
    }
    default:
      return null;
  }
}

const weekLink = (data: AppData, weekId: LocalDate, now: number, asOf: number) =>
  buildLink('w', encodeWeek({ ...buildWeekOffer(data, weekId, now), asOf }));

/**
 * Personal link with the student's coming appointments. Appointments of other weeks
 * that were not confirmed yet stay out, because they may still change.
 */
function appointmentsLink(data: AppData, studentId: string, now: number): string | null {
  const student = data.students.find(({ id }) => id === studentId);
  if (!student) return null;
  const preparedWeeks = data.outbox
    .filter((m) => m.type === 'confirmation' && m.sentAt === null && m.studentId === studentId)
    .flatMap((m) => confirmedInWeek(data, studentId, m.weekId).map((a) => a.id));
  const appointments = data.appointments
    .filter((a) => a.studentId === studentId && a.status === 'confirmed' && berlinToInstant(a.date, a.start) > now)
    .filter((a) => a.announced !== null || preparedWeeks.includes(a.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
    .slice(0, MAX_LINK_APPOINTMENTS)
    .map((a) => ({ id: a.id, date: a.date, start: a.start, end: a.end, movedByInstructor: wasMoved(a) }));
  const { firstName, lastName } = student;
  return buildLink('t', encodeAppointments({ studentId, firstName, lastName, phone: data.settings.phone, appointments }));
}

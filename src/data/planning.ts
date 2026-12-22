import { nameKey } from '../domain/person';
import { classifyCancellation, type CancellationResult } from '../domain/cancellation';
import { createDayPlan, findConflicts, overlaps, type DayPlan, type PlacementConflict } from '../domain/schedule';
import { berlinToInstant, formatLongDate, formatTime, isWeekOver, mondayOf, type LocalDate } from '../domain/time';
import type { SlotRequest } from '../links/requestLink';
import type { Slot } from '../links/slots';
import { appointmentCancelledMessage } from '../messages/messages';
import { newMessage, wasMoved } from './outbox';
import type { AppData, StoredAppointment, StoredRequest, Student } from './schema';
import { runStep, StalePreviewError, type Write } from './steps';

export type PlacementProblem = PlacementConflict | 'past' | 'maxPerWeek' | 'lengthNotAllowed';

export const MIN_APPOINTMENT_MINUTES = 15;
export const MAX_APPOINTMENT_MINUTES = 240;

export class PlacementError extends Error {
  constructor(readonly problems: readonly PlacementProblem[]) {
    super(problems.join(', '));
  }
}

export function planFor(data: AppData, date: LocalDate): DayPlan | null {
  return data.days.find((day) => day.date === date) ?? createDayPlan(date, data.settings.work);
}

export function studentName(data: AppData, studentId: string): string {
  const student = data.students.find(({ id }) => id === studentId);
  return student ? `${student.firstName} ${student.lastName}` : 'Unbekannt';
}

/** Appointments that count towards the weekly limit. Late cancellations do, others do not. */
export function countInWeek(appointments: readonly StoredAppointment[], studentId: string, weekId: LocalDate): number {
  return appointments.filter(
    (a) =>
      a.studentId === studentId &&
      mondayOf(a.date) === weekId &&
      (a.status === 'confirmed' || a.status === 'cancelled_late'),
  ).length;
}

/** Checks new or changed appointments together, so two of them can also swap places. */
export function findProblems(data: AppData, candidates: readonly StoredAppointment[], now: number): PlacementProblem[] {
  const candidateIds = new Set(candidates.map((candidate) => candidate.id));
  const others = data.appointments.filter((a) => !candidateIds.has(a.id));
  const all = [...others, ...candidates];
  const confirmed = all.filter((a) => a.status === 'confirmed');
  const problems = new Set<PlacementProblem>();

  for (const candidate of candidates) {
    const { studentId, date, start, end } = candidate;
    const original = data.appointments.find((a) => a.id === candidate.id);
    for (const conflict of findConflicts(candidate, planFor(data, date), data.blocks, confirmed)) problems.add(conflict);
    if (end - start < MIN_APPOINTMENT_MINUTES || end - start > MAX_APPOINTMENT_MINUTES) problems.add('lengthNotAllowed');

    const isMoved = original?.date !== date || original.start !== start;
    const isPast = (a: StoredAppointment) => berlinToInstant(a.date, a.start) <= now;
    if (isMoved && (isPast(candidate) || (original && isPast(original)))) problems.add('past');

    const weekId = mondayOf(date);
    const isNewInWeek = !original || mondayOf(original.date) !== weekId;
    if (isNewInWeek && countInWeek(all, studentId, weekId) > data.settings.maxPerWeek) problems.add('maxPerWeek');
  }
  return [...problems];
}

export function newAppointment(studentId: string, { date, start, end }: Slot, id = 'new'): StoredAppointment {
  return {
    id, studentId, date, start, end, status: 'confirmed', chargeable: false, movedByInstructor: false,
    announced: null, cancelledAt: null, isSettled: false,
  };
}

const slotText = ({ date, start }: Slot) => `${formatLongDate(date)}, ${formatTime(start)}`;

export function writeAppointments(data: AppData, candidates: StoredAppointment[]): Write[] {
  const problems = findProblems(data, candidates, Date.now());
  if (problems.length > 0) throw new PlacementError(problems);
  return candidates.map((value) => ({ store: 'appointments', key: value.id, value }));
}

/** The label is only shown to the instructor, so it may contain the name. */
export function placeAppointment(name: string, studentId: string, slot: Slot): Promise<void> {
  return runStep(`${name} eingetragen: ${slotText(slot)}`, (data) => {
    if (!data.students.some((student) => student.id === studentId)) throw new StalePreviewError();
    return writeAppointments(data, [newAppointment(studentId, slot, crypto.randomUUID())]);
  });
}

function findConfirmed(data: AppData, id: string): StoredAppointment {
  const appointment = data.appointments.find((a) => a.id === id && a.status === 'confirmed');
  if (!appointment) throw new StalePreviewError();
  return appointment;
}

function moveTo(appointment: StoredAppointment, { date, start, end }: Slot): StoredAppointment {
  return { ...appointment, date, start, end };
}

export function changeAppointment(name: string, id: string, slot: Slot): Promise<void> {
  return runStep(`${name} geändert: ${slotText(slot)}`, (data) => {
    const appointment = findConfirmed(data, id);
    const changed = moveTo(appointment, slot);
    if (appointment.date === slot.date && appointment.start === slot.start && appointment.end === slot.end) return [];
    return writeAppointments(data, [changed]);
  });
}

/** Both appointments take the other's start and keep their own length. */
export function swapped(a: StoredAppointment, b: StoredAppointment): [StoredAppointment, StoredAppointment] {
  const at = (appointment: StoredAppointment, target: StoredAppointment) =>
    moveTo(appointment, {
      date: target.date, start: target.start, end: target.start + appointment.end - appointment.start,
    });
  return [at(a, b), at(b, a)];
}

export function swapAppointments(id: string, otherId: string): Promise<void> {
  return runStep('Zwei Termine getauscht', (data) =>
    writeAppointments(data, swapped(findConfirmed(data, id), findConfirmed(data, otherId))));
}

export function cancelAppointment(name: string, id: string, withMessage: boolean): Promise<void> {
  return runStep(`Termin von ${name} abgesagt`, (data) => {
    const appointment = findConfirmed(data, id);
    const writes: Write[] = [
      { store: 'appointments', key: id, value: { ...appointment, status: 'cancelled_by_instructor', chargeable: false } },
    ];
    if (withMessage) {
      writes.push(newMessage({
        type: 'cancelled_by_instructor', studentId: appointment.studentId,
        // The student knows the announced time, not a later change that was never sent.
        text: appointmentCancelledMessage(data.settings.messages, appointment.announced ?? appointment),
      }));
    }
    return writes;
  });
}

export function setRequestStatus(name: string, id: string, status: StoredRequest['status']): Promise<void> {
  return runStep(`Wünsche von ${name} ${status === 'done' ? 'erledigt' : 'wieder geöffnet'}`, (data) => {
    const request = data.requests.find((r) => r.id === id);
    if (!request) throw new StalePreviewError();
    // Only one open request per student and week.
    const others = status === 'open' ? openRequestsOf(data, request.studentId, request.weekId) : [];
    return [
      ...others.map((other): Write => ({ store: 'requests', key: other.id, value: { ...other, status: 'done' } })),
      { store: 'requests', key: id, value: { ...request, status } },
    ];
  });
}

/** Students whose name fits, ignoring case and spaces. */
export function matchStudents(data: AppData, { firstName, lastName }: Pick<SlotRequest, 'firstName' | 'lastName'>): Student[] {
  const key = nameKey(firstName, lastName);
  return data.students.filter((student) => nameKey(student.firstName, student.lastName) === key);
}

export function openRequestsOf(data: AppData, studentId: string, weekId: LocalDate): StoredRequest[] {
  return data.requests.filter((r) => r.status === 'open' && r.studentId === studentId && r.weekId === weekId);
}

export interface RequestImport {
  request: SlotRequest;
  /** null creates a new student with the name from the message. */
  studentId: string | null;
  /** The instructor saw and confirmed that existing open wishes get replaced. */
  replaceConfirmed: boolean;
}

export interface CancellationImport {
  studentId: string;
  appointmentId: string;
  /** When the message reached the instructor. This decides about the costs. */
  arrivedAt: number;
}

export function classifyArrival(appointment: StoredAppointment, arrivedAt: number): CancellationResult {
  const result = classifyCancellation({ ...appointment, movedByInstructor: wasMoved(appointment) }, arrivedAt);
  const { announced } = appointment;
  // Moved to an earlier time without telling the student: the known time still counts.
  const isKnownAhead = announced !== null && berlinToInstant(announced.date, announced.start) > arrivedAt;
  return result === 'tooLate' && wasMoved(appointment) && isKnownAhead ? 'free' : result;
}

function cancelByStudent(data: AppData, { studentId, appointmentId, arrivedAt }: CancellationImport, now: number): Write[] {
  const appointment = findConfirmed(data, appointmentId);
  if (appointment.studentId !== studentId || arrivedAt > now) throw new StalePreviewError();
  const result = classifyArrival(appointment, arrivedAt);
  if (result === 'tooLate') throw new StalePreviewError();
  const { date, start, end } = appointment;
  const isChargeable = result === 'chargeable';
  return [
    {
      store: 'appointments', key: appointmentId,
      value: {
        ...appointment, status: isChargeable ? 'cancelled_late' : 'cancelled_free', chargeable: isChargeable, cancelledAt: arrivedAt,
      },
    },
    ...(berlinToInstant(date, start) > now
      ? [newMessage({ type: 'slot_free', studentId: null, weekId: mondayOf(date), slot: { date, start, end } })]
      : []),
  ];
}

/** Stores the confirmed replies. A known reply is skipped; of several per student the last one stays open. */
export function importReplies(items: readonly RequestImport[], cancellations: readonly CancellationImport[] = []): Promise<void> {
  const count = items.length + cancellations.length;
  const label = count === 1 ? '1 Nachricht übernommen' : `${count} Nachrichten übernommen`;
  return runStep(label, (data) => replyWrites(data, items, cancellations, Date.now()));
}

export function replyWrites(
  data: AppData, items: readonly RequestImport[], cancellations: readonly CancellationImport[], now: number,
): Write[] {
  const students = new Map<string, Student>();
  const requests = new Map<string, StoredRequest>();
  const replaced = new Map<string, StoredRequest>();

  for (const { request, studentId: chosenId, replaceConfirmed } of items) {
    const { id, weekId, firstName, lastName, slots } = request;
    if (requests.has(id) || data.requests.some((known) => known.id === id)) continue;
    if (isWeekOver(weekId, now)) throw new StalePreviewError();
    if (chosenId !== null && !data.students.some((student) => student.id === chosenId)) throw new StalePreviewError();

    let studentId = chosenId;
    if (studentId === null) {
      const key = nameKey(firstName, lastName);
      const student = students.get(key) ?? {
        id: crypto.randomUUID(), firstName, lastName, phone: '', note: '', active: true,
      };
      students.set(key, student);
      studentId = student.id;
    }
    const previous = openRequestsOf(data, studentId, weekId);
    if (previous.length > 0 && !replaceConfirmed) throw new StalePreviewError();
    for (const old of previous) replaced.set(old.id, { ...old, status: 'done' });
    for (const [otherId, other] of requests) {
      if (other.studentId === studentId && other.weekId === weekId) requests.set(otherId, { ...other, status: 'done' });
    }
    requests.set(id, { id, weekId, studentId, slots, receivedAt: now, status: 'open' });
  }
  return [
    ...cancellations.flatMap((cancellation) => cancelByStudent(data, cancellation, now)),
    ...[...students.values()].map((value): Write => ({ store: 'students', key: value.id, value })),
    ...[...replaced.values(), ...requests.values()].map((value): Write => ({ store: 'requests', key: value.id, value })),
  ];
}

export type WishStatus =
  | { kind: 'fixed' }
  | { kind: 'impossible'; problems: PlacementProblem[] }
  /** Ids of other students with an open wish for the same time. */
  | { kind: 'possible'; rivals: string[] };

export function wishStatus(data: AppData, studentId: string, slot: Slot, now: number): WishStatus {
  const isFixed = data.appointments.some(
    (a) => a.status === 'confirmed' && a.studentId === studentId && a.date === slot.date && overlaps(a, slot),
  );
  if (isFixed) return { kind: 'fixed' };
  const problems = findProblems(data, [newAppointment(studentId, slot)], now);
  if (problems.length > 0) return { kind: 'impossible', problems };
  return { kind: 'possible', rivals: wishersOf(data, slot).filter((id) => id !== studentId) };
}

/** Ids of all students with an open wish that overlaps this time. */
export function wishersOf(data: AppData, slot: Slot): string[] {
  const ids = data.requests
    .filter((r) => r.status === 'open' && r.slots.some((wish) => wish.date === slot.date && overlaps(wish, slot)))
    .map((r) => r.studentId);
  return [...new Set(ids)];
}

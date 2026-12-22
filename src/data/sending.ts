import { addDays, berlinToInstant, formatLongDate, formatTime, instantToBerlin, type LocalDate } from '../domain/time';
import { confirmedInWeek, isSameSlot, newMessage, wasMoved } from './outbox';
import { newAppointment, openRequestsOf, replyWrites, wishStatus, writeAppointments, type RequestImport } from './planning';
import type { Slot } from '../links/slots';
import type { AppData, StoredAppointment } from './schema';
import { runSilently, runStep, StalePreviewError, withWrites, type Write } from './steps';

export interface PendingAnswer {
  studentId: string;
  type: 'confirmation' | 'no_slot';
  /** At least one wish could still be granted. */
  hasPossibleWish: boolean;
}

/** Students who still have to hear about their appointments or wishes of the week. */
export function pendingAnswers(data: AppData, weekId: LocalDate, now: number): PendingAnswer[] {
  const isPrepared = (studentId: string, type: PendingAnswer['type']) =>
    data.outbox.some((m) => m.sentAt === null && m.type === type && m.studentId === studentId && m.weekId === weekId);

  return data.students.flatMap(({ id: studentId }): PendingAnswer[] => {
    const wishes = openRequestsOf(data, studentId, weekId)
      .flatMap((request) => request.slots)
      .map((slot) => wishStatus(data, studentId, slot, now));
    const hasPossibleWish = wishes.some((wish) => wish.kind === 'possible');
    const isNew = confirmedInWeek(data, studentId, weekId).some((a) => a.announced === null && isAhead(a, now));
    if (isNew) return isPrepared(studentId, 'confirmation') ? [] : [{ studentId, type: 'confirmation', hasPossibleWish }];
    const isUnanswered = wishes.some((wish) => wish.kind !== 'fixed') && !isPrepared(studentId, 'no_slot');
    return isUnanswered ? [{ studentId, type: 'no_slot', hasPossibleWish }] : [];
  });
}

const isAhead = ({ date, start }: StoredAppointment, now: number) => berlinToInstant(date, start) > now;

/** Prepares the chosen answers and closes the open wishes of these students. */
export function prepareAnswers(weekId: LocalDate, chosen: readonly Pick<PendingAnswer, 'studentId' | 'type'>[]): Promise<void> {
  const label = chosen.length === 1 ? '1 Nachricht vorbereitet' : `${chosen.length} Nachrichten vorbereitet`;
  return runStep(label, (data) => {
    const pending = pendingAnswers(data, weekId, Date.now());
    return chosen.flatMap(({ studentId, type }): Write[] => {
      if (!pending.some((answer) => answer.studentId === studentId && answer.type === type)) throw new StalePreviewError();
      return [
        newMessage({ type, studentId, weekId }),
        ...openRequestsOf(data, studentId, weekId).map(
          (request): Write => ({ store: 'requests', key: request.id, value: { ...request, status: 'done' } }),
        ),
      ];
    });
  });
}

/** Stores the reply, fixes one of its times and prepares the confirmation, all in one step. */
export function acceptWish(name: string, item: RequestImport, slot: Slot): Promise<void> {
  return runStep(`${name} eingetragen: ${formatLongDate(slot.date)}, ${formatTime(slot.start)}`, (data) => {
    const imported = replyWrites(data, [item], [], Date.now());
    const next = withWrites(data, imported);
    const request = next.requests.find((r) => r.id === item.request.id);
    if (!request?.slots.some((wish) => isSameSlot(wish, slot))) throw new StalePreviewError();
    const { studentId, weekId } = request;
    const isPrepared = data.outbox.some(
      (m) => m.type === 'confirmation' && m.sentAt === null && m.studentId === studentId && m.weekId === weekId,
    );
    return [
      ...imported,
      ...writeAppointments(next, [newAppointment(studentId, slot, crypto.randomUUID())]),
      { store: 'requests', key: request.id, value: { ...request, status: 'done' } },
      ...(isPrepared ? [] : [newMessage({ type: 'confirmation', studentId, weekId })]),
    ];
  });
}

/** The instructor confirms that the message went out. From now on the student knows these appointments. */
export function markSent(id: string, text: string): Promise<void> {
  return runStep('Nachricht abgehakt', (data) => {
    const message = data.outbox.find((entry) => entry.id === id && entry.sentAt === null);
    if (!message) throw new StalePreviewError();
    const now = Date.now();
    const told =
      message.type === 'confirmation' ? confirmedInWeek(data, message.studentId, message.weekId).filter((a) => isAhead(a, now))
      : message.type === 'changed' ? data.appointments.filter((a) => a.id === message.appointmentId)
      : [];
    return [
      { store: 'outbox', key: id, value: { ...message, text, sentAt: now } },
      ...told.map((a): Write => ({
        store: 'appointments', key: a.id,
        value: { ...a, announced: { date: a.date, start: a.start, end: a.end }, movedByInstructor: wasMoved(a) },
      })),
    ];
  });
}

export function discardMessage(id: string): Promise<void> {
  return runStep('Nachricht entfernt', (data) => {
    if (!data.outbox.some((entry) => entry.id === id && entry.sentAt === null)) throw new StalePreviewError();
    return [{ store: 'outbox', key: id, value: null }];
  });
}

function changeCharge(label: string, id: string, change: Partial<StoredAppointment>): Promise<void> {
  return runStep(label, (data) => {
    const appointment = data.appointments.find((a) => a.id === id && a.chargeable);
    if (!appointment) throw new StalePreviewError();
    return [{ store: 'appointments', key: id, value: { ...appointment, ...change } }];
  });
}

/** For example because of illness. The late cancellation itself stays recorded. */
export const liftCharge = (name: string, id: string) =>
  changeCharge(`Markierung bei ${name} aufgehoben`, id, { chargeable: false, isSettled: false });

export const setSettled = (name: string, id: string, isSettled: boolean) =>
  changeCharge(`${name} ${isSettled ? 'erledigt' : 'wieder offen'}`, id, { isSettled });

export const openCharges = (data: AppData) => data.appointments.filter((a) => a.chargeable && !a.isSettled);

/** Removes data after the retention period. Open chargeable cancellations stay until they are settled. */
export function removeOldData(now = Date.now()): Promise<void> {
  return runSilently((data) => {
    const lastDate = addDays(instantToBerlin(now).date, -data.settings.retentionDays);
    const isOld = (date: LocalDate) => date <= lastDate;
    const isOldInstant = (instant: number) => isOld(instantToBerlin(instant).date);
    const charges = new Set(openCharges(data).map((a) => a.id));
    const removals = (store: Write['store'], keys: string[]) => keys.map((key) => ({ store, key, value: null }) as Write);
    return [
      ...removals('appointments', data.appointments.filter((a) => isOld(a.date) && !charges.has(a.id)).map((a) => a.id)),
      ...removals('requests', data.requests.filter((r) => isOld(addDays(r.weekId, 6))).map((r) => r.id)),
      ...removals('blocks', data.blocks.filter((b) => isOld(b.date)).map((b) => b.id)),
      ...removals('days', data.days.filter((d) => isOld(d.date)).map((d) => d.date)),
      ...removals('outbox', data.outbox.filter((m) => isOldInstant(m.sentAt ?? m.createdAt)).map((m) => m.id)),
    ];
  });
}

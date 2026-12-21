import { isExamDay } from '../domain/blocking';
import {
  createDayPlan, findAffectedAppointments, latestEnd, validateDayPlan,
  type DayPlan, type TimeRange, type WorkSettings,
} from '../domain/schedule';
import { formatLongDate, type LocalDate } from '../domain/time';
import { appointmentCancelledMessage, examMessage } from '../messages/messages';
import { getDb, notifyDataChanged, SETTINGS_KEY, STORES } from './db';
import type { AppData, Settings, StoredBlock, Student } from './schema';
import { newMessage } from './outbox';
import { clearSteps, defaultSettings, runStep, StalePreviewError, type Write } from './steps';

/** Replaces everything in one transaction: either all data is restored or nothing changes. */
export async function replaceAll(data: AppData): Promise<void> {
  const tx = (await getDb()).transaction(STORES, 'readwrite');
  const writes: Promise<unknown>[] = STORES.map((store) => tx.objectStore(store).clear());
  writes.push(tx.objectStore('settings').put(data.settings, SETTINGS_KEY));
  for (const day of data.days) writes.push(tx.objectStore('days').put(day));
  for (const block of data.blocks) writes.push(tx.objectStore('blocks').put(block));
  for (const student of data.students) writes.push(tx.objectStore('students').put(student));
  for (const request of data.requests) writes.push(tx.objectStore('requests').put(request));
  for (const appointment of data.appointments) writes.push(tx.objectStore('appointments').put(appointment));
  for (const message of data.outbox) writes.push(tx.objectStore('outbox').put(message));
  await Promise.all([...writes, tx.done]);
  clearSteps();
  notifyDataChanged();
}

export async function updateSettings(changes: Partial<Omit<Settings, 'work'>>): Promise<void> {
  const tx = (await getDb()).transaction('settings', 'readwrite');
  const current = (await tx.store.get(SETTINGS_KEY)) ?? defaultSettings();
  await tx.store.put({ ...current, ...changes }, SETTINGS_KEY);
  await tx.done;
  notifyDataChanged();
}

/**
 * Changes the default times. Days that already have confirmed appointments keep
 * their current times, so a new default can never invalidate an appointment.
 */
export async function updateWorkSettings(work: WorkSettings): Promise<void> {
  const tx = (await getDb()).transaction(['settings', 'days', 'appointments'], 'readwrite');
  const current = (await tx.objectStore('settings').get(SETTINGS_KEY)) ?? defaultSettings();
  const appointments = await tx.objectStore('appointments').getAll();
  const dates = new Set(appointments.filter((a) => a.status === 'confirmed').map((a) => a.date));
  for (const date of dates) {
    const plan = createDayPlan(date, current.work);
    if (plan && !(await tx.objectStore('days').get(date))) await tx.objectStore('days').put(plan);
  }
  await tx.objectStore('settings').put({ ...current, work }, SETTINGS_KEY);
  await tx.done;
  clearSteps();
  notifyDataChanged();
}

export type NewBlock = TimeRange & Pick<StoredBlock, 'type' | 'note'>;

export interface DayChange {
  date: LocalDate;
  /** Omit to keep the current times. */
  plan?: DayPlan;
  addBlocks?: readonly NewBlock[];
  /** Ids of the appointments that the instructor saw in the preview and agreed to cancel. */
  confirmedAffectedIds: readonly string[];
}

/** Changes a day, cancels the affected appointments and prepares the messages in one step. */
export function applyDayChange(change: DayChange): Promise<void> {
  const { date, addBlocks = [], confirmedAffectedIds } = change;
  const label = `${addBlocks.length > 0 ? 'Zeit gesperrt' : 'Zeiten geändert'}: ${formatLongDate(date)}`;
  return runStep(label, (data) => {
    const defaultPlan = createDayPlan(date, data.settings.work);
    const storedPlan = data.days.find((day) => day.date === date);
    const plan = change.plan ?? storedPlan ?? defaultPlan;
    const isValid =
      plan?.date === date &&
      validateDayPlan(plan).length === 0 &&
      addBlocks.every(
        (block) =>
          block.start < block.end &&
          latestEnd(date) !== null &&
          (block.type !== 'exam' || isExamDay(date)),
      );
    if (!plan || !isValid) throw new RangeError('Invalid day change');

    const newBlocks = addBlocks.map((block) => ({ ...block, id: crypto.randomUUID(), date }));
    const confirmed = data.appointments.filter((a) => a.status === 'confirmed');
    const affectedIds = new Set(
      findAffectedAppointments(plan, [...data.blocks, ...newBlocks], confirmed).map((a) => a.id),
    );
    if (affectedIds.size !== confirmedAffectedIds.length || !confirmedAffectedIds.every((id) => affectedIds.has(id))) {
      throw new StalePreviewError();
    }

    const writes: Write[] = [];
    // Days equal to the default are not stored, so they follow later changes of the settings.
    if (change.plan) writes.push({ store: 'days', key: date, value: isSamePlan(plan, defaultPlan) ? null : plan });
    const texts = data.settings.messages;
    for (const block of newBlocks) {
      writes.push({ store: 'blocks', key: block.id, value: block });
      if (block.type === 'exam') {
        writes.push(newMessage({ id: examMessageId(block.id), type: 'exam', studentId: null, text: examMessage(texts, date, block) }));
      }
    }
    for (const appointment of confirmed.filter((a) => affectedIds.has(a.id))) {
      writes.push({
        store: 'appointments', key: appointment.id,
        value: { ...appointment, status: 'cancelled_by_instructor', chargeable: false },
      });
      writes.push(newMessage({
        type: 'cancelled_by_instructor', studentId: appointment.studentId,
        text: appointmentCancelledMessage(texts, appointment.announced ?? appointment),
      }));
    }
    return writes;
  });
}

function isSamePlan(a: DayPlan, b: DayPlan | null): boolean {
  return (
    a.start === b?.start && a.end === b.end &&
    a.break?.start === b.break?.start && a.break?.end === b.break?.end
  );
}

const examMessageId = (blockId: string) => `exam-${blockId}`;

/** Removes a block and its exam message, unless that was already sent. */
export function deleteBlock(id: string): Promise<void> {
  return runStep('Sperrzeit aufgehoben', (data) => {
    if (!data.blocks.some((block) => block.id === id)) throw new StalePreviewError();
    const message = data.outbox.find((entry) => entry.id === examMessageId(id));
    return [
      { store: 'blocks', key: id, value: null },
      ...(message?.sentAt === null ? [{ store: 'outbox' as const, key: message.id, value: null }] : []),
    ];
  });
}

export async function saveStudent(student: Student): Promise<void> {
  await (await getDb()).put('students', student);
  notifyDataChanged();
}

/** Deletes a student together with all requests, appointments and messages. */
export async function deleteStudent(studentId: string): Promise<void> {
  const stores = ['requests', 'appointments', 'outbox'] as const;
  const tx = (await getDb()).transaction(['students', ...stores], 'readwrite');
  await tx.objectStore('students').delete(studentId);
  for (const name of stores) {
    const store = tx.objectStore(name);
    for (const entry of await store.getAll()) {
      if (entry.studentId === studentId) await store.delete(entry.id);
    }
  }
  await tx.done;
  clearSteps();
  notifyDataChanged();
}

import { deleteDB, openDB } from 'idb';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import { berlinToInstant } from '../domain/time';
import { messageText } from '../instructor/outboxText';
import { decodeAppointments } from '../links/appointmentsLink';
import { decodeWeek } from '../links/weekLink';
import { DB_NAME, getDb } from './db';
import { cancelAppointment, changeAppointment, countInWeek, importReplies, placeAppointment, PlacementError, swapAppointments } from './planning';
import { applyDayChange, replaceAll } from './repository';
import { appDataSchema, type AppData, type StoredAppointment } from './schema';
import { acceptWish, discardMessage, liftCharge, markSent, openCharges, pendingAnswers, prepareAnswers, removeOldData, setSettled } from './sending';
import { loadAll, StalePreviewError, undoLastStep } from './steps';
import { testAppointment, testStudent } from './testData';

const NOW = Date.parse('2026-12-18T18:00:00Z');
const MONDAY = '2026-12-21';
const TUESDAY = '2026-12-22';
const slot = (date: string, start: number, end = start + 60) => ({ date, start, end });
const told = (a: StoredAppointment): StoredAppointment => ({ ...a, announced: slot(a.date, a.start, a.end) });
const request = (id: string, studentId: string, ...slots: ReturnType<typeof slot>[]) => ({
  id, studentId, weekId: MONDAY, slots, receivedAt: 1, status: 'open' as const,
});

const base: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '+491701234567', firstUsedAt: 1,
    lastBackupAt: null, installHintDismissed: false,
  },
  days: [], blocks: [], requests: [], outbox: [],
  students: [testStudent('a'), testStudent('b')],
  appointments: [testAppointment('x', 'a', MONDAY, 9), testAppointment('y', 'b', MONDAY, 10)],
};
const open = async () => {
  const data = await loadAll();
  return data.outbox.filter((m) => m.sentAt === null).map((m) => ({ ...m, now: messageText(data, m, Date.now()) }));
};
const payload = (text: string | null) => /#[wt]=([\w-]+)$/.exec(text ?? '')![1]!;

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  await replaceAll(base);
});
afterEach(() => vi.restoreAllMocks());

describe('acceptWish', () => {
  const wish = {
    id: '00000000-0000-4000-8000-000000000001', weekId: MONDAY, firstName: 'Test', lastName: 'Neu',
    slots: [slot(TUESDAY, 480), slot(TUESDAY, 540), slot(MONDAY, 540)],
  };
  const item = { request: wish, studentId: null, replaceConfirmed: false };

  it('stores student, appointment and confirmation in one step that can be undone', async () => {
    await acceptWish('Test Neu', item, wish.slots[0]!);
    const data = await loadAll();
    const student = data.students.find((s) => s.lastName === 'Neu')!;
    expect(data.requests).toMatchObject([{ id: wish.id, studentId: student.id, status: 'done' }]);
    expect(data.appointments.filter((a) => a.studentId === student.id)).toMatchObject([{ date: TUESDAY, start: 480 }]);
    expect((await open()).filter((m) => m.type === 'confirmation')).toMatchObject([{ studentId: student.id, now: expect.stringContaining('08:00') }]);
    await undoLastStep();
    expect(await loadAll()).toEqual(base);
  });

  it('a second time extends the same message and creates no second student', async () => {
    await acceptWish('Test Neu', item, wish.slots[0]!);
    await acceptWish('Test Neu', item, wish.slots[1]!);
    const data = await loadAll();
    expect(data.students).toHaveLength(3);
    expect(data.outbox).toHaveLength(1);
    expect((await open())[0]!.now).toContain('09:00');
  });

  it('changes nothing if the time is taken, was not wished for or would replace wishes unasked', async () => {
    await expect(acceptWish('Test Neu', item, wish.slots[2]!)).rejects.toThrow(PlacementError);
    await expect(acceptWish('Test Neu', item, slot(TUESDAY, 600))).rejects.toThrow(StalePreviewError);
    const withWish = { ...base, requests: [request('r1', 'a', slot(TUESDAY, 600))] };
    await replaceAll(withWish);
    await expect(acceptWish('Test', { ...item, studentId: 'a' }, wish.slots[0]!)).rejects.toThrow(StalePreviewError);
    expect(await loadAll()).toEqual(withWish);
  });
});

describe('answers of the week', () => {
  it('prepares confirmations and refusals and closes the wishes', async () => {
    const data = { ...base, appointments: [base.appointments[0]!], requests: [request('r1', 'a', slot(MONDAY, 540)), request('r2', 'b', slot(MONDAY, 540))] };
    await replaceAll(data);
    expect(pendingAnswers(data, MONDAY, NOW)).toEqual([
      { studentId: 'a', type: 'confirmation', hasPossibleWish: false }, { studentId: 'b', type: 'no_slot', hasPossibleWish: false },
    ]);
    await prepareAnswers(MONDAY, pendingAnswers(data, MONDAY, NOW));
    const messages = await open();
    const confirmation = messages.find((m) => m.type === 'confirmation')!;
    expect(confirmation.now).toMatch(/^Deine festen Termine: Montag, 21\.12\.2026, 09:00\. Ansehen oder absagen: http\S+#t=/);
    expect(decodeAppointments(payload(confirmation.now))).toEqual({
      ok: true,
      value: {
        studentId: 'a', firstName: 'Test', lastName: 'Person a', phone: '+491701234567',
        appointments: [{ id: 'x', ...slot(MONDAY, 540), movedByInstructor: false }],
      },
    });
    const refusal = messages.find((m) => m.type === 'no_slot')!;
    const offer = decodeWeek(payload(refusal.now));
    expect(offer.ok && offer.value.freeSlots.some((s) => s.date === MONDAY && s.start === 540)).toBe(false);
    const after = await loadAll();
    expect(after.requests.map((r) => r.status)).toEqual(['done', 'done']);
    expect(pendingAnswers(after, MONDAY, NOW)).toEqual([]);
  });

  it('warns if a wish could still be granted', () => {
    const data = { ...base, requests: [request('r', 'a', slot(TUESDAY, 480))], appointments: [] };
    expect(pendingAnswers(data, MONDAY, NOW)).toEqual([{ studentId: 'a', type: 'no_slot', hasPossibleWish: true }]);
  });

  it('an unsent confirmation follows the plan without an extra message', async () => {
    await prepareAnswers(MONDAY, [{ studentId: 'a', type: 'confirmation' }]);
    await changeAppointment('Test', 'x', slot(TUESDAY, 600));
    await placeAppointment('Test', 'a', slot(TUESDAY, 480));
    const messages = await open();
    expect(messages).toHaveLength(1);
    expect(messages[0]!.now).toContain('Dienstag, 22.12.2026, 08:00 und Dienstag, 22.12.2026, 10:00.');
    await cancelAppointment('Test', 'x', false);
    await cancelAppointment('Test', (await loadAll()).appointments.find((a) => a.status === 'confirmed' && a.studentId === 'a')!.id, false);
    expect(await open()).toEqual([]);
  });

  it('checking off stores the text and what the student knows', async () => {
    await prepareAnswers(MONDAY, [{ studentId: 'a', type: 'confirmation' }]);
    const [message] = await open();
    await markSent(message!.id, message!.now!);
    const data = await loadAll();
    expect(data.outbox).toMatchObject([{ sentAt: NOW, text: message!.now }]);
    expect(data.appointments.map((a) => a.announced)).toEqual([slot(MONDAY, 540), null]);
    await undoLastStep();
    expect((await loadAll()).appointments).toEqual(base.appointments);
  });
});

describe('changing a known appointment', () => {
  beforeEach(() => replaceAll({ ...base, appointments: base.appointments.map(told) }));

  it('prepares one message with the old and the current time', async () => {
    await changeAppointment('Test', 'x', slot(TUESDAY, 480));
    await changeAppointment('Test', 'x', slot(TUESDAY, 600));
    const messages = await open();
    expect(messages).toHaveLength(1);
    expect(messages[0]!.now).toMatch(/^Dein Termin wurde geändert: vorher Montag, 21\.12\.2026, 09:00–10:00, jetzt Dienstag, 22\.12\.2026, 10:00–11:00\. http/);
    const link = decodeAppointments(payload(messages[0]!.now));
    expect(link.ok && link.value.appointments[0]!.movedByInstructor).toBe(true);
    await markSent(messages[0]!.id, messages[0]!.now!);
    expect((await loadAll()).appointments[0]).toMatchObject({ announced: slot(TUESDAY, 600), movedByInstructor: true });
    expect(await open()).toEqual([]);
  });

  it('drops the message when the appointment returns to the known time', async () => {
    await changeAppointment('Test', 'x', slot(TUESDAY, 480));
    await changeAppointment('Test', 'x', slot(MONDAY, 540));
    expect(await open()).toEqual([]);
  });

  it('informs both students about a swap, and undo removes the messages', async () => {
    await swapAppointments('x', 'y');
    expect((await open()).map((m) => [m.type, m.studentId])).toEqual(expect.arrayContaining([['changed', 'a'], ['changed', 'b']]));
    await undoLastStep();
    expect(await open()).toEqual([]);
  });

  it('a cancelled move names the time the student knows', async () => {
    await changeAppointment('Test', 'x', slot('2026-12-23', 480));
    await applyDayChange({ date: '2026-12-23', addBlocks: [{ start: 480, end: 540, type: 'unavailable', note: '' }], confirmedAffectedIds: ['x'] });
    expect((await open()).map((m) => m.now)).toEqual(['Dein Termin am 21.12.2026 um 09:00 fällt aus. Er wird nicht berechnet.']);
  });
});

describe('cancellation by the student', () => {
  const start = berlinToInstant(MONDAY, 540);
  const HOUR = 3_600_000;
  const cancel = (arrivedAt: number, appointmentId = 'x', studentId = 'a') =>
    importReplies([], [{ studentId, appointmentId, arrivedAt }]);
  const at = (instant: number) => vi.mocked(Date.now).mockReturnValue(instant);

  beforeEach(() => replaceAll({ ...base, appointments: base.appointments.map(told) }));

  it.each([
    ['exactly 24:00 hours before', 24 * HOUR, 'cancelled_free', false],
    ['23:59 hours before', 24 * HOUR - 60_000, 'cancelled_late', true],
  ])('%s', async (_, before, status, chargeable) => {
    // The message is pasted later than it arrived; only the arrival counts.
    at(start - HOUR);
    await cancel(start - before);
    const data = await loadAll();
    expect(data.appointments[0]).toMatchObject({ status, chargeable, cancelledAt: start - before });
    expect(countInWeek(data.appointments, 'a', MONDAY)).toBe(chargeable ? 1 : 0);
    const [message] = await open();
    expect(message!.now).toMatch(/^Ein Termin ist frei: Montag, 21\.12\.2026, 09:00\. http\S+#w=/);
    const offer = decodeWeek(payload(message!.now));
    expect(offer.ok && offer.value.freeSlots.filter((s) => s.date === MONDAY).map((s) => s.start)).toContain(540);
  });

  it('is free after a move, whether the student was told or not', async () => {
    await changeAppointment('Test', 'x', slot(MONDAY, 480));
    at(start - 2 * HOUR);
    await cancel(start - 2 * HOUR);
    expect((await loadAll()).appointments[0]).toMatchObject({ status: 'cancelled_free', chargeable: false });
  });

  it('is refused after the start, from the future, twice and for others', async () => {
    at(start + HOUR);
    await expect(cancel(start)).rejects.toBeInstanceOf(StalePreviewError);
    await expect(cancel(start + 2 * HOUR)).rejects.toBeInstanceOf(StalePreviewError);
    await expect(cancel(start - HOUR, 'x', 'b')).rejects.toBeInstanceOf(StalePreviewError);
    await cancel(start - HOUR);
    await expect(cancel(start - HOUR)).rejects.toBeInstanceOf(StalePreviewError);
    // The time is over, so nobody is told about a free slot.
    expect(await open()).toEqual([]);
  });

  it('stays chargeable when someone else takes the slot, until it is lifted', async () => {
    at(start - HOUR);
    await cancel(start - HOUR);
    await placeAppointment('Test', 'b', slot(MONDAY, 540));
    expect((await open()).filter((m) => m.type === 'slot_free').map((m) => m.now)).toEqual([null]);
    expect(openCharges(await loadAll())).toHaveLength(1);
    await setSettled('Test', 'x', true);
    expect(openCharges(await loadAll())).toHaveLength(0);
    await setSettled('Test', 'x', false);
    await liftCharge('Test', 'x');
    // The new appointment has a random id, so the order is not fixed.
    expect((await loadAll()).appointments.find((a) => a.id === 'x')).toMatchObject({ status: 'cancelled_late', chargeable: false });
  });
});

it('removes messages only on request', async () => {
  await prepareAnswers(MONDAY, [{ studentId: 'a', type: 'confirmation' }]);
  await discardMessage((await open())[0]!.id);
  expect(pendingAnswers(await loadAll(), MONDAY, NOW)).toHaveLength(2);
});

it('deletes data after 90 days but keeps open charges', async () => {
  const late = { status: 'cancelled_late' as const, chargeable: true };
  await replaceAll({
    ...base,
    appointments: [
      testAppointment('old', 'a', '2026-09-19', 9), testAppointment('kept', 'a', '2026-09-21', 9),
      testAppointment('charge', 'a', '2026-06-01', 9, late), testAppointment('settled', 'a', '2026-06-01', 10, { ...late, isSettled: true }),
    ],
    blocks: [{ id: 'b', ...slot('2026-09-01', 480), type: 'unavailable', note: '' }],
    requests: [{ ...request('r', 'a'), weekId: '2026-09-07' }],
  });
  await removeOldData();
  const data = await loadAll();
  expect(data.appointments.map((a) => a.id).sort()).toEqual(['charge', 'kept']);
  expect([data.blocks, data.requests]).toEqual([[], []]);
  expect(data.students).toHaveLength(2);
});

it('reads data and backups from before phase 6', async () => {
  const { announced: _a, cancelledAt: _c, isSettled: _s, ...oldAppointment } = testAppointment('x', 'a', MONDAY, 9, { movedByInstructor: true });
  const { messages: _m, retentionDays: _r, ...oldSettings } = base.settings;
  const restored = v.parse(appDataSchema, { ...base, settings: oldSettings, appointments: [oldAppointment] });
  expect(restored.settings).toEqual(base.settings);
  expect(restored.appointments[0]).toMatchObject({ announced: null, isSettled: false });

  (await getDb()).close();
  await deleteDB(DB_NAME);
  const old = await openDB(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore('settings');
      db.createObjectStore('days', { keyPath: 'date' });
      for (const store of ['blocks', 'students', 'requests', 'appointments', 'outbox']) db.createObjectStore(store, { keyPath: 'id' });
    },
  });
  await old.put('settings', oldSettings, 'main');
  await old.put('appointments', oldAppointment);
  old.close();
  vi.resetModules();
  const fresh = await import('./steps');
  const data = await fresh.loadAll();
  expect(data.settings).toEqual(base.settings);
  expect(data.appointments).toEqual([testAppointment('x', 'a', MONDAY, 9)]);
  expect(v.safeParse(appDataSchema, { ...data, students: base.students }).success).toBe(true);
});

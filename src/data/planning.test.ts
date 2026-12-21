import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import type { SlotRequest } from '../links/requestLink';
import {
  cancelAppointment, changeAppointment, countInWeek, findProblems, importReplies, newAppointment, placeAppointment,
  PlacementError, setRequestStatus, swapAppointments, wishStatus, type RequestImport,
} from './planning';
import { applyDayChange, deleteStudent, replaceAll, saveStudent } from './repository';
import { appDataSchema, type AppData } from './schema';
import { loadAll, StalePreviewError, undoLastStep } from './steps';
import { testAppointment, testStudent } from './testData';
import * as v from 'valibot';

const NOW = Date.parse('2026-12-18T18:00:00Z');
const MONDAY = '2026-12-21';
const TUESDAY = '2026-12-22';
const FRIDAY = '2026-12-25';

const base: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '', firstUsedAt: 1, lastBackupAt: null, installHintDismissed: false,
  },
  days: [], blocks: [], requests: [], outbox: [],
  students: [testStudent('a'), testStudent('b')],
  appointments: [testAppointment('x', 'a', MONDAY, 9), testAppointment('y', 'b', MONDAY, 10)],
};
const slot = (date: string, start: number, end = start + 60) => ({ date, start, end });
const times = (data: AppData) => data.appointments.map((a) => [a.id, a.date, a.start, a.end]);

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  await replaceAll(base);
});
afterEach(() => vi.restoreAllMocks());

describe('placing appointments', () => {
  it.each([
    ['another appointment', slot(MONDAY, 570), 'overlapsAppointment'],
    ['the break', slot(MONDAY, 800), 'break'],
    ['the end of work', slot(FRIDAY, 1000), 'outsideWorkingHours'],
    ['Sunday', slot('2026-12-27', 600), 'outsideWorkingHours'],
    ['the past', slot('2026-12-18', 600), 'past'],
    ['the minimum length', slot(TUESDAY, 600, 610), 'lengthNotAllowed'],
  ])('is refused because of %s', async (_, wanted, problem) => {
    const attempt = placeAppointment('Test', 'a', wanted);
    await expect(attempt).rejects.toBeInstanceOf(PlacementError);
    await expect(attempt).rejects.toMatchObject({ problems: [problem] });
    expect(await loadAll()).toEqual(base);
  });

  it('is refused in a blocked time', async () => {
    await replaceAll({ ...base, blocks: [{ id: 'k', ...slot(TUESDAY, 480), type: 'unavailable', note: '' }] });
    await expect(placeAppointment('Test', 'a', slot(TUESDAY, 500))).rejects.toMatchObject({ problems: ['blocked'] });
  });

  it('allows 3 per student and week, counting late cancellations but no others', async () => {
    const appointments = [
      testAppointment('1', 'a', MONDAY, 8),
      testAppointment('2', 'a', MONDAY, 9, { status: 'cancelled_late', chargeable: true }),
      testAppointment('3', 'a', MONDAY, 10, { status: 'cancelled_free' }),
      testAppointment('4', 'a', MONDAY, 11, { status: 'cancelled_by_instructor' }),
    ];
    await replaceAll({ ...base, appointments });
    expect(countInWeek(appointments, 'a', MONDAY)).toBe(2);
    await placeAppointment('Test', 'a', slot(TUESDAY, 480));
    await expect(placeAppointment('Test', 'a', slot(TUESDAY, 540))).rejects.toMatchObject({ problems: ['maxPerWeek'] });
    await placeAppointment('Test', 'a', slot('2026-12-28', 540));
    await placeAppointment('Test', 'b', slot(TUESDAY, 540));
  });

  it('never stores two overlapping appointments when both are placed at once', async () => {
    const results = await Promise.allSettled([
      placeAppointment('Test', 'a', slot(TUESDAY, 480)), placeAppointment('Test', 'b', slot(TUESDAY, 510)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await loadAll()).appointments).toHaveLength(3);
  });
});

describe('changing appointments', () => {
  it('changes length and time without marking a draft as moved', async () => {
    await changeAppointment('Test', 'y', slot(MONDAY, 600, 690));
    expect((await loadAll()).appointments[1]).toMatchObject({ end: 690, movedByInstructor: false });
    await changeAppointment('Test', 'y', slot(TUESDAY, 480, 570));
    expect((await loadAll()).appointments[1]).toMatchObject({ date: TUESDAY, start: 480, end: 570, movedByInstructor: false });
    expect((await loadAll()).outbox).toEqual([]);
  });

  it('does not extend into the next appointment', async () => {
    await expect(changeAppointment('Test', 'x', slot(MONDAY, 540, 615))).rejects.toMatchObject({ problems: ['overlapsAppointment'] });
  });

  it('swaps two appointments and keeps their lengths', async () => {
    await replaceAll({ ...base, appointments: [base.appointments[0]!, testAppointment('y', 'b', TUESDAY, 10, { end: 690 })] });
    await swapAppointments('x', 'y');
    expect(times(await loadAll())).toEqual([['x', TUESDAY, 600, 660], ['y', MONDAY, 540, 630]]);
  });

  it('refuses a swap if the longer one does not fit', async () => {
    await replaceAll({
      ...base,
      appointments: [...base.appointments, testAppointment('z', 'b', TUESDAY, 10, { end: 690 })],
    });
    await expect(swapAppointments('x', 'z')).rejects.toBeInstanceOf(PlacementError);
  });

  it('does not move an appointment that has started, but can extend it', async () => {
    vi.mocked(Date.now).mockReturnValue(Date.parse('2026-12-21T09:15:00Z'));
    await expect(changeAppointment('Test', 'y', slot(TUESDAY, 600))).rejects.toMatchObject({ problems: ['past'] });
    await changeAppointment('Test', 'y', slot(MONDAY, 600, 675));
  });

  it('cancels free of charge, with or without a message', async () => {
    await cancelAppointment('Test', 'x', false);
    expect((await loadAll()).outbox).toEqual([]);
    await cancelAppointment('Test', 'y', true);
    const data = await loadAll();
    expect(data.appointments.map((a) => [a.status, a.chargeable])).toEqual(Array(2).fill(['cancelled_by_instructor', false]));
    expect(data.outbox).toMatchObject([{ studentId: 'b', text: 'Dein Termin am 21.12.2026 um 10:00 fällt aus. Er wird nicht berechnet.' }]);
  });
});

const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const reply = (n: number, changes: Partial<SlotRequest> = {}): SlotRequest => ({
  id: uuid(n), weekId: MONDAY, firstName: 'Neu', lastName: 'Person', slots: [slot(TUESDAY, 480)], ...changes,
});
const item = (request: SlotRequest, studentId: string | null, replaceConfirmed = false): RequestImport => ({
  request, studentId, replaceConfirmed,
});
const states = (data: AppData) => data.requests.map((r) => [r.id, r.studentId, r.status]);

describe('importing replies', () => {
  it('stores the same reply only once', async () => {
    await importReplies([item(reply(1), 'a'), item(reply(1), 'a')]);
    await importReplies([item(reply(1), 'b')]);
    expect(states(await loadAll())).toEqual([[uuid(1), 'a', 'open']]);
  });

  it('replaces open wishes only after confirmation and keeps fixed appointments', async () => {
    await importReplies([item(reply(1), 'a')]);
    await expect(importReplies([item(reply(2), 'a')])).rejects.toBeInstanceOf(StalePreviewError);
    await importReplies([item(reply(2), 'a', true)]);
    const data = await loadAll();
    expect(states(data)).toEqual([[uuid(1), 'a', 'done'], [uuid(2), 'a', 'open']]);
    expect(data.appointments).toEqual(base.appointments);
    // The replaced message stays known, so pasting it again cannot bring it back.
    await importReplies([item(reply(1), 'a', true)]);
    expect(states(await loadAll())).toEqual(states(data));
  });

  it('creates one student for several replies and keeps the latest open', async () => {
    await importReplies([item(reply(1), null), item(reply(2, { firstName: 'NEU' }), null)]);
    const data = await loadAll();
    expect(data.students).toHaveLength(3);
    expect(data.requests.map((r) => r.status)).toEqual(['done', 'open']);
  });

  it('refuses weeks that are over and unknown students', async () => {
    await expect(importReplies([item(reply(1, { weekId: '2026-12-07' }), 'a')])).rejects.toBeInstanceOf(StalePreviewError);
    await expect(importReplies([item(reply(1), 'deleted')])).rejects.toBeInstanceOf(StalePreviewError);
    expect(await loadAll()).toEqual(base);
  });

  it('reopening keeps one open request per student', async () => {
    await importReplies([item(reply(1), 'a')]);
    await importReplies([item(reply(2), 'a', true)]);
    await setRequestStatus('Test', uuid(1), 'open');
    expect((await loadAll()).requests.map((r) => r.status)).toEqual(['open', 'done']);
  });
});

describe('wishStatus', () => {
  const request = (id: string, studentId: string) => ({
    id, studentId, weekId: MONDAY, slots: [slot(TUESDAY, 480)], receivedAt: 1, status: 'open' as const,
  });
  const data: AppData = { ...base, requests: [request('1', 'a'), request('2', 'b')] };

  it('names competing students, fixed and impossible wishes', () => {
    expect(wishStatus(data, 'a', slot(TUESDAY, 480), NOW)).toEqual({ kind: 'possible', rivals: ['b'] });
    expect(wishStatus(data, 'a', slot(MONDAY, 540), NOW)).toEqual({ kind: 'fixed' });
    expect(wishStatus(data, 'b', slot(MONDAY, 540), NOW)).toEqual({ kind: 'impossible', problems: ['overlapsAppointment'] });
    const blocked = { ...data, blocks: [{ id: 'k', ...slot(TUESDAY, 480), type: 'exam' as const, note: '' }] };
    expect(wishStatus(blocked, 'a', slot(TUESDAY, 480), NOW)).toEqual({ kind: 'impossible', problems: ['blocked'] });
  });
});

describe('undo', () => {
  it('reverts several steps in reverse order', async () => {
    await importReplies([item(reply(1), null)]);
    await placeAppointment('Test', 'a', slot(TUESDAY, 480));
    await swapAppointments('x', 'y');
    await cancelAppointment('Test', 'x', true);
    await applyDayChange({ date: '2026-12-23', addBlocks: [{ start: 480, end: 540, type: 'exam', note: '' }], confirmedAffectedIds: [] });
    for (let i = 0; i < 5; i++) await undoLastStep();
    expect(await loadAll()).toEqual(base);
    await undoLastStep();
    expect(await loadAll()).toEqual(base);
  });

  it('refuses if the entry was changed in between', async () => {
    await importReplies([item(reply(1), null)]);
    const created = (await loadAll()).students.find((s) => s.firstName === 'Neu')!;
    await saveStudent({ ...created, note: 'Test' });
    await expect(undoLastStep()).rejects.toBeInstanceOf(StalePreviewError);
    expect((await loadAll()).requests).toHaveLength(1);
  });

  it('cannot bring back a deleted student', async () => {
    await cancelAppointment('Test', 'x', true);
    await deleteStudent('a');
    await undoLastStep();
    const data = await loadAll();
    expect(JSON.stringify(data)).not.toContain('"a"');
  });
});

it('a backup with overlapping appointments is invalid', () => {
  expect(v.safeParse(appDataSchema, base).success).toBe(true);
  const overlapping = { ...base, appointments: [...base.appointments, newAppointment('a', slot(MONDAY, 570), 'z')] };
  expect(v.safeParse(appDataSchema, overlapping).success).toBe(false);
  expect(findProblems(overlapping, [], NOW)).toEqual([]);
});

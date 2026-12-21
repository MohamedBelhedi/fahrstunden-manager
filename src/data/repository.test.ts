import { beforeEach, describe, expect, it } from 'vitest';
import { createDayPlan, DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import {
  applyDayChange, deleteBlock, deleteStudent, replaceAll, updateWorkSettings,
} from './repository';
import { loadAll, StalePreviewError } from './steps';
import type { AppData } from './schema';
import { testAppointment, testStudent } from './testData';

const WEDNESDAY = '2026-12-23';
const MONDAY = '2026-12-21';

const base: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '', firstUsedAt: 1, lastBackupAt: null,
    installHintDismissed: false,
  },
  days: [], blocks: [], requests: [], outbox: [],
  students: [testStudent('a'), testStudent('b')],
  appointments: [testAppointment('x', 'a', WEDNESDAY, 9), testAppointment('y', 'b', WEDNESDAY, 12)],
};

beforeEach(() => replaceAll(base));

describe('applyDayChange', () => {
  const exam = { start: 480, end: 600, type: 'exam' as const, note: '' };

  it('blocks an exam, cancels affected appointments and prepares both messages', async () => {
    await applyDayChange({ date: WEDNESDAY, addBlocks: [exam], confirmedAffectedIds: ['x'] });
    const data = await loadAll();
    expect(data.blocks).toHaveLength(1);
    expect(data.appointments.map((a) => [a.id, a.status, a.chargeable])).toEqual([
      ['x', 'cancelled_by_instructor', false], ['y', 'confirmed', false],
    ]);
    const texts = new Map(data.outbox.map((m) => [m.studentId, m.text]));
    expect(texts.get(null)).toBe('Am 23.12.2026 ist Prüfung. Von 08:00 bis 10:00 sind keine Termine möglich.');
    expect(texts.get('a')).toBe('Dein Termin am 23.12.2026 um 09:00 fällt aus. Er wird nicht berechnet.');
    expect(data.outbox).toHaveLength(2);
  });

  it.each([[[]], [['y']], [['x', 'y']]])('changes nothing if the preview %j is outdated', async (ids) => {
    await expect(
      applyDayChange({ date: WEDNESDAY, addBlocks: [exam], confirmedAffectedIds: ids }),
    ).rejects.toBeInstanceOf(StalePreviewError);
    expect(await loadAll()).toEqual(base);
  });

  it('rejects exams on other days, invalid plans and Sundays', async () => {
    const plan = createDayPlan('2026-12-25', DEFAULT_WORK_SETTINGS)!;
    const changes = [
      { date: MONDAY, addBlocks: [exam] },
      { date: '2026-12-25', plan: { ...plan, end: 1100 } },
      { date: '2026-12-27', addBlocks: [{ ...exam, type: 'unavailable' as const }] },
    ];
    for (const change of changes) {
      await expect(applyDayChange({ ...change, confirmedAffectedIds: [] })).rejects.toBeInstanceOf(RangeError);
    }
    expect(await loadAll()).toEqual(base);
  });

  it('stores a changed day and forgets it when it returns to the default', async () => {
    const plan = createDayPlan(MONDAY, DEFAULT_WORK_SETTINGS)!;
    await applyDayChange({ date: MONDAY, plan: { ...plan, start: 510 }, confirmedAffectedIds: [] });
    expect((await loadAll()).days).toEqual([{ ...plan, start: 510 }]);
    await applyDayChange({ date: MONDAY, plan, confirmedAffectedIds: [] });
    expect((await loadAll()).days).toEqual([]);
  });

  it('removes the unsent exam message together with the block', async () => {
    await applyDayChange({ date: '2026-12-24', addBlocks: [exam], confirmedAffectedIds: [] });
    await deleteBlock((await loadAll()).blocks[0]!.id);
    expect(await loadAll()).toEqual(base);
  });
});

it('keeps the times of days with appointments when the defaults change', async () => {
  await updateWorkSettings({ ...DEFAULT_WORK_SETTINGS, break: { start: 720, end: 780 } });
  const data = await loadAll();
  expect(data.settings.work.break).toEqual({ start: 720, end: 780 });
  expect(data.days).toEqual([createDayPlan(WEDNESDAY, DEFAULT_WORK_SETTINGS)]);
});

it('deletes a student with all their data and nobody else', async () => {
  const message = { type: 'confirmation' as const, text: 'Test', createdAt: 1, sentAt: null, weekId: null, appointmentId: null, slot: null };
  await replaceAll({
    ...base,
    requests: [{ id: 'r', weekId: MONDAY, studentId: 'a', slots: [], receivedAt: 1, status: 'open' }],
    outbox: [{ id: 'm1', studentId: 'a', ...message }, { id: 'm2', studentId: 'b', ...message }, { id: 'm3', studentId: null, ...message }],
  });
  await deleteStudent('a');
  const data = await loadAll();
  expect(data.students.map((s) => s.id)).toEqual(['b']);
  expect(data.appointments.map((a) => a.id)).toEqual(['y']);
  expect(data.requests).toEqual([]);
  expect(data.outbox.map((m) => m.id)).toEqual(['m2', 'm3']);
});

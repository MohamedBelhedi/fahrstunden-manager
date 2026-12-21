// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import { decryptBackup, encryptBackup, isBackupDue } from './backup';
import type { AppData } from './schema';
import { testAppointment, testStudent } from './testData';

const PASSWORD = 'nur-ein-testwert';
const DAY = 24 * 60 * 60 * 1000;
const data: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '+491701234567', firstUsedAt: 0, lastBackupAt: null,
    installHintDismissed: true,
  },
  days: [{ date: '2026-12-21', start: 510, end: 1080, break: { start: 720, end: 780 } }],
  blocks: [{ id: 'b', date: '2026-12-23', start: 480, end: 600, type: 'exam', note: '' }],
  students: [testStudent('a', { firstName: 'Zoë', note: '<b>Notiz</b> 🚗' })],
  requests: [{ id: 'r', weekId: '2026-12-21', studentId: 'a', slots: [{ date: '2026-12-21', start: 510, end: 570 }], receivedAt: 5, status: 'open' }],
  appointments: [testAppointment('x', 'a', '2026-12-22', 9)],
  outbox: [{ id: 'm', type: 'exam', studentId: null, text: 'Test', createdAt: 1, sentAt: null, weekId: null, appointmentId: null, slot: null }],
};

describe('backup', () => {
  it('restores everything and does not contain readable data', async () => {
    const text = await encryptBackup(data, PASSWORD, 42);
    expect(text).not.toContain('Person');
    expect(text).not.toContain('491701234567');
    expect(await decryptBackup(text, PASSWORD)).toEqual({ createdAt: 42, data });
  });
  it('rejects a wrong password and a manipulated file', async () => {
    const text = await encryptBackup(data, PASSWORD, 42);
    await expect(decryptBackup(text, `${PASSWORD}!`)).rejects.toMatchObject({ reason: 'wrongPassword' });
    const file = JSON.parse(text) as { data: string };
    file.data = (file.data[0] === 'A' ? 'B' : 'A') + file.data.slice(1);
    await expect(decryptBackup(JSON.stringify(file), PASSWORD)).rejects.toMatchObject({ reason: 'wrongPassword' });
  });
  it.each(['', '{}', 'null', '{"format":"terminefs-backup","version":2}'])('rejects the foreign file %j', async (text) => {
    await expect(decryptBackup(text, PASSWORD)).rejects.toMatchObject({ reason: 'notABackup' });
  });
  it('rejects invalid content, even if it was encrypted correctly', async () => {
    const lateFriday = { date: '2026-12-25', start: 480, end: 1200, break: { start: 720, end: 780 } };
    for (const broken of [{ ...data, days: [lateFriday] }, { ...data, students: [] }]) {
      const text = await encryptBackup(broken, PASSWORD, 42);
      await expect(decryptBackup(text, PASSWORD)).rejects.toMatchObject({ reason: 'invalidContent' });
    }
  });
  it('requires a long password', async () => {
    await expect(encryptBackup(data, 'kurz', 42)).rejects.toThrow(RangeError);
  });
});

describe('isBackupDue', () => {
  it('reminds after 7 days', () => {
    expect(isBackupDue(data, 7 * DAY - 1)).toBe(false);
    expect(isBackupDue(data, 7 * DAY)).toBe(true);
    const saved = { ...data, settings: { ...data.settings, lastBackupAt: 5 * DAY } };
    expect(isBackupDue(saved, 11 * DAY)).toBe(false);
    expect(isBackupDue(saved, 12 * DAY)).toBe(true);
  });
  it('stays quiet without data', () => {
    expect(isBackupDue({ ...data, students: [], days: [], blocks: [] }, 99 * DAY)).toBe(false);
  });
});

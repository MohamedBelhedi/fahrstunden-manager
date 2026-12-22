import { describe, expect, it } from 'vitest';
import type { AppData, OutboxMessage } from '../data/schema';
import { testAppointment, testStudent } from '../data/testData';
import { DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import { nextStep, openTasks } from './nextSteps';

const NOW = Date.parse('2026-12-18T18:00:00Z');
const MONDAY = '2026-12-21';
const LATER = '2027-01-04';

const base: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '', firstUsedAt: 1,
    lastBackupAt: null, installHintDismissed: false,
  },
  days: [], blocks: [], requests: [], outbox: [], appointments: [], students: [testStudent('a'), testStudent('b')],
};
const request = (id: string, studentId: string, weekId = MONDAY) => ({
  id, studentId, weekId, slots: [{ date: weekId, start: 540, end: 600 }], receivedAt: 1, status: 'open' as const,
});
const confirmation: OutboxMessage = {
  id: 'm', type: 'confirmation', studentId: 'a', text: '', createdAt: 1, sentAt: null, weekId: MONDAY, appointmentId: null, slot: null,
};

describe('nextStep', () => {
  it('starts with sharing the upcoming week and then waits for replies', () => {
    expect(nextStep(base, NOW)).toEqual({ kind: 'share', weekId: MONDAY });
    const shared = { ...base, settings: { ...base.settings, sharedWeeks: [MONDAY] } };
    expect(nextStep(shared, NOW)).toEqual({ kind: 'wait', reason: 'shared' });
    // One week later the next week has to be shared.
    expect(nextStep(shared, NOW + 7 * 24 * 60 * 60_000)).toEqual({ kind: 'share', weekId: '2026-12-28' });
  });

  it('asks for a decision, also in a later week', () => {
    expect(nextStep({ ...base, requests: [request('r', 'a', LATER)] }, NOW)).toEqual({ kind: 'decide', weekId: LATER, studentIds: ['a'] });
  });

  it('leads from the decision to the prepared message and to sending', () => {
    const placed = { ...base, requests: [request('r', 'a')], appointments: [testAppointment('x', 'a', MONDAY, 9)] };
    expect(nextStep(placed, NOW)).toEqual({ kind: 'prepare', weekId: MONDAY, count: 1 });
    const prepared = { ...placed, requests: [], outbox: [confirmation] };
    expect(nextStep(prepared, NOW)).toEqual({ kind: 'send', count: 1, onlyConfirmations: true });
  });

  it('a wish that lost its slot needs an answer, not a decision', () => {
    const data = { ...base, requests: [request('r', 'b')], appointments: [testAppointment('x', 'a', MONDAY, 9, { announced: { date: MONDAY, start: 540, end: 600 } })] };
    expect(openTasks(data, NOW)).toEqual([{ kind: 'prepare', weekId: MONDAY, count: 1 }]);
  });

  it('ignores past weeks', () => {
    expect(openTasks({ ...base, requests: [request('r', 'a', '2026-12-07')] }, NOW)).toEqual([]);
  });
});

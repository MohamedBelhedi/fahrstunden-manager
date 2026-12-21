import { expect, it } from 'vitest';
import { requestMessage, weekMessage } from './messages';
import { fridayReminder } from './reminder';

it('writes the week message', () => {
  expect(weekMessage({}, '2026-12-21', true, 3, 'LINK')).toBe(
    'Die Termine für nächste Woche sind da. Wähle bis zu 3 Wunschtermine: LINK',
  );
  expect(weekMessage({}, '2026-12-28', false, 1, 'LINK')).toBe(
    'Die Termine für die Woche ab 28.12.2026 sind da. Wähle einen Wunschtermin: LINK',
  );
});

it('writes the request message', () => {
  const slots = [{ date: '2026-12-21', start: 480, end: 540 }, { date: '2026-12-22', start: 885, end: 945 }];
  expect(requestMessage('Test Eins', slots, 'LINK')).toBe(
    'Test Eins: Wunschtermine Montag, 21.12.2026, 08:00 und Dienstag, 22.12.2026, 14:45. LINK',
  );
});

it('creates a weekly reminder that starts on the next Friday', () => {
  const start = (now: string) => /DTSTART;TZID=Europe\/Berlin:(\S+)/.exec(fridayReminder(1110, Date.parse(now)))?.[1];
  expect(start('2026-12-21T12:00:00Z')).toBe('20261225T183000');
  expect(start('2026-12-25T12:00:00Z')).toBe('20261225T183000');
  expect(start('2026-12-26T12:00:00Z')).toBe('20270101T183000');
  const lines = fridayReminder(1110, 0).split('\r\n');
  expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=FR');
  expect(lines.every((line) => line.length <= 75 && !line.includes('\n'))).toBe(true);
});

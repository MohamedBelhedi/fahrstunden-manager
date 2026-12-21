import { expect, it } from 'vitest';
import { decodeAppointments, encodeAppointments } from './appointmentsLink';
import { decodeCancellation, encodeCancellation } from './cancellationLink';
import { buildLink, encodePayload } from './codec';
import { parseReplies } from './replies';
import { encodeRequest, type SlotRequest } from './requestLink';

const request = (n: number): SlotRequest => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, weekId: '2026-12-21', firstName: 'Test', lastName: `Person ${n}`,
  slots: [{ date: '2026-12-22', start: 480, end: 540 }],
});
const cancellation = { id: request(9).id, studentId: request(8).id, appointmentId: request(7).id };
const message = (n: number) => `Test Person ${n}: Wunschtermine Dienstag. https://example.test/app/#r=${encodeRequest(request(n))}`;

it('finds several replies with chat headers in between and drops repeated ones', () => {
  const text = `[18.12.26, 19:01] Test: ${message(1)}\n\n[18.12.26, 19:05] Test: ${message(2)}\n${message(1)}`;
  expect(parseReplies(text)).toEqual([1, 2].map((n) => ({ kind: 'request', request: request(n) })));
});

it('reports damaged, foreign and cancellation links next to good ones', () => {
  const cut = message(1).slice(0, -20);
  const newer = `#r=${encodePayload({ ...request(1), v: 2 })}`;
  expect(parseReplies(`${cut} ${newer} #w=abc #c=abc #c=${encodeCancellation(cancellation)} #r= ${message(2)}`).map((r) => (r.kind === 'broken' ? r.reason : r.kind))).toEqual([
    'broken', 'unknownVersion', 'other', 'broken', 'cancellation', 'broken', 'request',
  ]);
});

it('rejects a forged reply with 4 slots', () => {
  const s = [480, 540, 600, 660].map((start) => [1, start, start + 60]);
  const forged = encodePayload({ i: request(1).id, w: '2026-12-21', n: ['Test', 'Person'], s });
  expect(parseReplies(`#r=${forged}`)).toEqual([{ kind: 'broken', reason: 'broken' }]);
});

it('ignores text without links', () => {
  expect(parseReplies('Hallo, geht Montag?')).toEqual([]);
});

it('reads its own cancellation and rejects forged ids', () => {
  expect(decodeCancellation(encodeCancellation(cancellation))).toEqual({ ok: true, value: cancellation });
  expect(decodeCancellation(encodeCancellation({ ...cancellation, appointmentId: '<b>x</b>' })).ok).toBe(false);
});

it('keeps the personal link short, even with many appointments and long names', () => {
  const name = 'Ö'.repeat(50);
  const appointments = Array.from({ length: 30 }, (_, i) => ({
    id: crypto.randomUUID(), date: `2027-01-${String(i + 1).padStart(2, '0')}`, start: 480 + i, end: 540 + i, movedByInstructor: i % 2 === 0,
  }));
  const student = { studentId: crypto.randomUUID(), firstName: name, lastName: name, phone: '+491701234567', appointments };
  const payload = encodeAppointments(student);
  expect(() => buildLink('t', payload, 'https://ein-ziemlich-langer-name.github.io/terminefs/')).not.toThrow();
  const result = decodeAppointments(payload);
  expect(result.ok && result.value.appointments).toEqual(appointments.slice(0, 20));
  const reversed = [{ ...appointments[0]!, start: 600, end: 540 }];
  expect(decodeAppointments(encodeAppointments({ ...student, appointments: reversed })).ok).toBe(false);
});

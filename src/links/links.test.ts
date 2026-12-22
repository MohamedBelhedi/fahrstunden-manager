import { describe, expect, it } from 'vitest';
import type { AppData } from '../data/schema';
import { testAppointment, testStudent } from '../data/testData';
import { DEFAULT_WORK_SETTINGS } from '../domain/schedule';
import { berlinToInstant } from '../domain/time';
import { buildWeekOffer } from '../instructor/weekOffer';
import { MAX_LINK_LENGTH, parseHash } from '../routing/route';
import { buildLink, encodePayload, LinkTooLongError } from './codec';
import { decodeRequest, encodeRequest, type SlotRequest } from './requestLink';
import { decodeWeek, encodeWeek } from './weekLink';

const WEEK = '2026-12-21';
const FRIDAY_BEFORE = berlinToInstant('2026-12-18', 19 * 60);
const BASE = 'https://beispiel.github.io/terminefs/';

const data: AppData = {
  settings: {
    work: DEFAULT_WORK_SETTINGS, maxPerWeek: 3, messages: {}, retentionDays: 90, phone: '+491701234567', firstUsedAt: 0, lastBackupAt: null,
    installHintDismissed: true,
  },
  days: [],
  blocks: [
    { id: 'b1', date: '2026-12-23', start: 480, end: 600, type: 'exam', note: 'Geheimnotiz' },
    { id: 'b2', date: '2026-12-24', start: 480, end: 1080, type: 'unavailable', note: 'Krank' },
  ],
  students: [testStudent('a', { firstName: 'Zacharias', lastName: 'Beispielname' })],
  requests: [],
  appointments: [testAppointment('x', 'a', WEEK, 9)],
  outbox: [],
};
const offer = buildWeekOffer(data, WEEK, FRIDAY_BEFORE);

describe('week link', () => {
  it('survives the round trip and stays short', () => {
    const link = buildLink('w', encodeWeek(offer), BASE);
    const route = parseHash(new URL(link).hash);
    if (route.area !== 'student') throw new Error('Wrong route');
    expect(decodeWeek(route.payload)).toEqual({ ok: true, value: offer });
    expect(link.length).toBeLessThan(400);
  });

  it('states when it was made; older links without that stay readable', () => {
    const made = decodeWeek(encodeWeek({ ...offer, asOf: FRIDAY_BEFORE + 59_999 }));
    expect(made.ok && made.value.asOf).toBe(FRIDAY_BEFORE);
    expect(decodeWeek(encodeWeek({ ...offer, asOf: null }))).toEqual({ ok: true, value: { ...offer, asOf: null } });
    expect(decodeWeek(encodeWeek({ ...offer, asOf: 1e15 }))).toEqual({ ok: false, reason: 'broken' });
  });

  it('contains neither names nor reasons, only exams', () => {
    const readable = JSON.stringify(decodeWeek(encodeWeek(offer)));
    for (const secret of ['Zacharias', 'Beispielname', 'Krank', 'Geheimnotiz', 'unavailable']) {
      expect(readable).not.toContain(secret);
    }
    expect(offer.blocks.map((block) => block.isExam)).toEqual([true, false]);
  });

  it('offers free slots only', () => {
    const starts = (date: string) => offer.freeSlots.filter((slot) => slot.date === date).map((slot) => slot.start / 60);
    expect(starts(WEEK)).toEqual([8, 10, 11, 12, 14.75, 15.75, 16.75]);
    expect(starts('2026-12-23')).toEqual([10, 11, 12, 14.75, 15.75, 16.75]);
    expect(starts('2026-12-24')).toEqual([]);
  });

  it('leaves out slots that have already started', () => {
    const later = buildWeekOffer(data, WEEK, berlinToInstant('2026-12-26', 11 * 60));
    expect(later.freeSlots).toEqual([{ date: '2026-12-26', start: 720, end: 780 }]);
  });

  it('fits even with very short lessons', () => {
    const settings = { ...data.settings, work: { ...DEFAULT_WORK_SETTINGS, lessonMinutes: 15 } };
    const short = buildWeekOffer({ ...data, settings }, WEEK, FRIDAY_BEFORE);
    expect(buildLink('w', encodeWeek(short), BASE).length).toBeLessThan(MAX_LINK_LENGTH);
  });

  const days = (first: number[]) => [first, [], [], [], [], []];
  const valid = { w: WEEK, p: '', m: 3, f: days([480, 60]), b: [] };

  it.each([
    ['no Monday', { ...valid, w: '2026-12-22' }],
    ['a limit above 3', { ...valid, m: 4 }],
    ['a script as phone number', { ...valid, p: 'javascript:alert(1)' }],
    ['a missing day', { ...valid, f: [[]] }],
    ['half a slot', { ...valid, f: days([480]) }],
    ['an empty slot', { ...valid, f: days([480, 0]) }],
    ['a slot after midnight', { ...valid, f: days([1400, 60]) }],
    ['a foreign block type', { ...valid, b: [[0, 480, 540, 2]] }],
    ['a reversed block', { ...valid, b: [[0, 540, 480, 1]] }],
  ])('rejects %s', (_, content) => {
    expect(decodeWeek(encodePayload(valid)).ok).toBe(true);
    expect(decodeWeek(encodePayload(content))).toEqual({ ok: false, reason: 'broken' });
  });

  it('distinguishes damaged links from other versions', () => {
    const payload = encodeWeek(offer);
    for (const damaged of ['abc', payload.slice(0, -8), encodePayload([])]) {
      expect(decodeWeek(damaged)).toEqual({ ok: false, reason: 'broken' });
    }
    expect(decodeWeek(encodePayload({ ...valid, v: 2 }))).toEqual({ ok: false, reason: 'unknownVersion' });
  });

  it('refuses to build a link that is too long', () => {
    expect(() => buildLink('w', 'a'.repeat(MAX_LINK_LENGTH), BASE)).toThrow(LinkTooLongError);
  });
});

describe('request link', () => {
  const slot = (start: number) => ({ date: WEEK, start: start * 60, end: (start + 1) * 60 });
  const request: SlotRequest = {
    id: '3f0c8a52-6a53-4c0e-9d0f-0d2a3b1c4d5e', weekId: WEEK, firstName: 'Test', lastName: 'Müller-Ößmann',
    slots: [slot(8), slot(9), { date: '2026-12-26', start: 720, end: 780 }],
  };
  const withSlots = (slots: SlotRequest['slots']) => decodeRequest(encodeRequest({ ...request, slots }));

  it('survives the round trip', () => {
    expect(decodeRequest(encodeRequest(request))).toEqual({ ok: true, value: request });
  });
  it('rejects a manipulated answer with 4 slots', () => {
    expect(withSlots([slot(8), slot(9), slot(10), slot(11)])).toEqual({ ok: false, reason: 'broken' });
  });
  it('rejects empty, repeated and overlapping wishes', () => {
    expect(withSlots([]).ok).toBe(false);
    expect(withSlots([slot(8), slot(8)]).ok).toBe(false);
    expect(withSlots([slot(8), { date: WEEK, start: 510, end: 570 }]).ok).toBe(false);
  });
  it('requires both names and limits their length', () => {
    for (const lastName of ['', '   ', 'x'.repeat(51)]) {
      expect(decodeRequest(encodeRequest({ ...request, lastName })).ok).toBe(false);
    }
  });
  it('stays short with the longest names', () => {
    const name = 'Ö'.repeat(50);
    expect(buildLink('r', encodeRequest({ ...request, firstName: name, lastName: name }), BASE).length).toBeLessThan(500);
  });
});

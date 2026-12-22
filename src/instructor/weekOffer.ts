import type { AppData } from '../data/schema';
import { addDays, berlinToInstant, type LocalDate } from '../domain/time';
import { WORKING_DAYS } from '../links/slots';
import type { WeekOffer } from '../links/weekLink';
import { buildDayView } from './dayView';

/** What students may see: times only, no names and no reasons other than exams. */
export function buildWeekOffer(data: AppData, weekId: LocalDate, now: number): WeekOffer {
  const offer: WeekOffer = {
    weekId, phone: data.settings.phone, maxPerWeek: data.settings.maxPerWeek, freeSlots: [], blocks: [], asOf: now,
  };
  for (let offset = 0; offset < WORKING_DAYS; offset++) {
    const date = addDays(weekId, offset);
    const day = buildDayView(data, date);
    if (!day) continue;
    for (const { kind, start, end } of day.timeline) {
      if (kind === 'free' && berlinToInstant(date, start) > now) offer.freeSlots.push({ date, start, end });
    }
    for (const { start, end, type } of day.blocks) {
      offer.blocks.push({ date, start, end, isExam: type === 'exam' });
    }
  }
  return offer;
}

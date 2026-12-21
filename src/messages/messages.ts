import type { TimeRange } from '../domain/schedule';
import { formatDate, formatLongDate, formatTime, type LocalDate } from '../domain/time';
import type { Slot } from '../links/slots';
import { fillTemplate, type CustomTexts } from './templates';

export function examMessage(texts: CustomTexts, date: LocalDate, { start, end }: TimeRange): string {
  return fillTemplate(texts, 'exam', { Datum: formatDate(date), von: formatTime(start), bis: formatTime(end) });
}

export function appointmentCancelledMessage(texts: CustomTexts, { date, start }: Slot): string {
  return fillTemplate(texts, 'cancelled_by_instructor', { Datum: formatDate(date), Uhrzeit: formatTime(start) });
}

export function weekMessage(
  texts: CustomTexts, weekId: LocalDate, isUpcoming: boolean, maxPerWeek: number, link: string,
): string {
  return fillTemplate(texts, 'week', {
    Woche: isUpcoming ? 'nächste Woche' : `die Woche ab ${formatDate(weekId)}`,
    Wunschtermine: maxPerWeek === 1 ? 'einen Wunschtermin' : `bis zu ${maxPerWeek} Wunschtermine`,
    Link: link,
  });
}

export function confirmationMessage(texts: CustomTexts, slots: readonly Slot[], link: string): string {
  return fillTemplate(texts, 'confirmation', { Liste: slotList(slots), Link: link });
}

export function noSlotMessage(texts: CustomTexts, link: string): string {
  return fillTemplate(texts, 'no_slot', { Link: link });
}

export function slotFreeMessage(texts: CustomTexts, { date, start }: Slot, link: string): string {
  return fillTemplate(texts, 'slot_free', { Datum: formatLongDate(date), Uhrzeit: formatTime(start), Link: link });
}

export function changedMessage(texts: CustomTexts, before: Slot, after: Slot, link: string): string {
  const text = ({ date, start, end }: Slot) => `${formatLongDate(date)}, ${formatTime(start)}–${formatTime(end)}`;
  return fillTemplate(texts, 'changed', { alt: text(before), neu: text(after), Link: link });
}

export function requestMessage(name: string, slots: readonly Slot[], link: string): string {
  return `${name}: Wunschtermine ${slotList(slots)}. ${link}`;
}

export function cancellationMessage(name: string, { date, start }: Slot, isChargeable: boolean, link: string): string {
  const cost = isChargeable ? 'kostenpflichtig' : 'kostenlos';
  return `${name} sagt ab: ${formatLongDate(date)}, ${formatTime(start)} (${cost}). ${link}`;
}

/** "Montag, 21.12.2026, 08:00 und Dienstag, 22.12.2026, 09:00" */
export function slotList(slots: readonly Slot[]): string {
  const items = slots.map((slot) => `${formatLongDate(slot.date)}, ${formatTime(slot.start)}`);
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join('; ')} und ${items.at(-1)}`;
}

import { updateSettings } from '../data/repository';
import { MAX_SHARED_WEEKS, type AppData } from '../data/schema';
import { pendingAnswers } from '../data/sending';
import { addDays, berlinToInstant, instantToBerlin, mondayOf, upcomingWeek, type LocalDate } from '../domain/time';
import { slotKey, type Slot } from '../links/slots';
import { messageText } from './outboxText';
import { buildWeekOffer } from './weekOffer';

export type Task =
  /** Prepared messages wait to be sent. */
  | { kind: 'send'; count: number; onlyConfirmations: boolean }
  /** Students whose wishes could be granted but who have no new appointment yet. */
  | { kind: 'decide'; weekId: LocalDate; studentIds: string[] }
  /** Decided, but the messages are not prepared yet. */
  | { kind: 'prepare'; weekId: LocalDate; count: number };

export type NextStep = Task | { kind: 'share'; weekId: LocalDate } | { kind: 'wait'; reason: 'shared' | 'full' };

/** Weeks from the current one on that have appointments or open wishes. */
export function plannedWeeks(data: AppData, now: number): LocalDate[] {
  const thisWeek = mondayOf(instantToBerlin(now).date);
  return [...new Set([
    ...data.appointments.filter((a) => a.status === 'confirmed').map((a) => mondayOf(a.date)),
    ...data.requests.filter((r) => r.status === 'open').map((r) => r.weekId),
  ])].filter((weekId) => weekId >= thisWeek && weekId <= addDays(thisWeek, 7 * 52)).sort();
}

/** Everything that is waiting for the instructor, most urgent first. */
export function openTasks(data: AppData, now: number): Task[] {
  const messages = data.outbox.filter((m) => m.sentAt === null && messageText(data, m, now) !== null);
  const send: Task[] = messages.length === 0 ? [] : [
    { kind: 'send', count: messages.length, onlyConfirmations: messages.every((m) => m.type === 'confirmation') },
  ];
  const decide: Task[] = [];
  const prepare: Task[] = [];
  for (const weekId of plannedWeeks(data, now)) {
    const pending = pendingAnswers(data, weekId, now);
    const undecided = pending.filter((answer) => answer.type === 'no_slot' && answer.hasPossibleWish);
    const decided = pending.length - undecided.length;
    if (undecided.length > 0) decide.push({ kind: 'decide', weekId, studentIds: undecided.map((answer) => answer.studentId) });
    if (decided > 0) prepare.push({ kind: 'prepare', weekId, count: decided });
  }
  return [...send, ...decide, ...prepare];
}

export function nextStep(data: AppData, now: number): NextStep {
  const task = openTasks(data, now)[0];
  if (task) return task;
  const weekId = upcomingWeek(now);
  if (data.settings.sharedWeeks?.includes(weekId)) return { kind: 'wait', reason: 'shared' };
  return buildWeekOffer(data, weekId, now).freeSlots.length > 0 ? { kind: 'share', weekId } : { kind: 'wait', reason: 'full' };
}

export interface OfferChanges {
  /** Offered in the last link, but no longer free. */
  taken: Slot[];
  /** Free now, but missing in the last link. */
  added: Slot[];
}

/** How the plan differs from the last link of the week, or null if that link is still right. */
export function offerChanges(data: AppData, weekId: LocalDate, now: number): OfferChanges | null {
  const shared = data.settings.sharedOffers?.find((offer) => offer.weekId === weekId);
  if (!shared) return null;
  const free = buildWeekOffer(data, weekId, now).freeSlots;
  const without = (slots: readonly Slot[], others: readonly Slot[]) => {
    const keys = new Set(others.map(slotKey));
    return slots.filter((slot) => berlinToInstant(slot.date, slot.start) > now && !keys.has(slotKey(slot)));
  };
  const changes = { taken: without(shared.slots, free), added: without(free, shared.slots) };
  return changes.taken.length + changes.added.length > 0 ? changes : null;
}

/** Remembers the week and its free slots as handed to a messenger. Past weeks are dropped. */
export function markWeekShared(data: AppData, weekId: LocalDate, now: number): Promise<void> {
  const thisWeek = mondayOf(instantToBerlin(now).date);
  const isOther = (other: LocalDate) => other >= thisWeek && other !== weekId;
  const weeks = (data.settings.sharedWeeks ?? []).filter(isOther);
  const offers = (data.settings.sharedOffers ?? []).filter((offer) => isOther(offer.weekId));
  const slots = buildWeekOffer(data, weekId, now).freeSlots;
  return updateSettings({
    sharedWeeks: [...weeks, weekId].slice(-MAX_SHARED_WEEKS),
    sharedOffers: [...offers, { weekId, slots }].slice(-MAX_SHARED_WEEKS),
  });
}

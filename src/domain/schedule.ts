import { weekdayOf, type LocalDate, type Minutes } from './time';

/** Half-open time range [start, end): 08:00–09:00 and 09:00–10:00 do not overlap. */
export interface TimeRange {
  start: Minutes;
  end: Minutes;
}

export interface WorkSettings {
  dayStart: Minutes;
  break: TimeRange;
  endMondayToThursday: Minutes;
  endFriday: Minutes;
  endSaturday: Minutes;
  lessonMinutes: number;
}

export interface DayPlan extends TimeRange {
  date: LocalDate;
  /** null on Saturday, which has no break. */
  break: TimeRange | null;
}

export interface Block extends TimeRange {
  date: LocalDate;
}

export interface Appointment extends TimeRange {
  id: string;
  date: LocalDate;
}

const at = (hours: number, minutes = 0): Minutes => hours * 60 + minutes;

export const ALLOWED_DAY_STARTS: readonly Minutes[] = [at(8), at(8, 30)];

/** Hard limits. Settings and day plans can only end earlier. */
const LATEST_END_FRIDAY = at(17, 30);
const LATEST_END_SATURDAY = at(13);
const END_OF_DAY = at(24);

export const DEFAULT_WORK_SETTINGS: WorkSettings = {
  dayStart: at(8),
  break: { start: at(13, 30), end: at(14, 45) },
  endMondayToThursday: at(18),
  endFriday: LATEST_END_FRIDAY,
  endSaturday: LATEST_END_SATURDAY,
  lessonMinutes: 60,
};

/** Latest possible end of work, or null on Sunday, which is always free. */
export function latestEnd(date: LocalDate): Minutes | null {
  const weekday = weekdayOf(date);
  if (weekday === 7) return null;
  if (weekday === 6) return LATEST_END_SATURDAY;
  if (weekday === 5) return LATEST_END_FRIDAY;
  return END_OF_DAY;
}

/** Day plan with the default times, or null on Sunday. */
export function createDayPlan(date: LocalDate, settings: WorkSettings): DayPlan | null {
  const limit = latestEnd(date);
  if (limit === null) return null;
  const weekday = weekdayOf(date);
  const end =
    weekday === 6 ? settings.endSaturday
    : weekday === 5 ? settings.endFriday
    : settings.endMondayToThursday;
  return {
    date,
    start: settings.dayStart,
    end: Math.min(end, limit),
    break: weekday === 6 ? null : { ...settings.break },
  };
}

export type DayPlanError =
  | 'sundayIsFree'
  | 'startNotAllowed'
  | 'endBeforeStart'
  | 'endTooLate'
  | 'breakMissing'
  | 'breakNotAllowed'
  | 'breakInvalid';

export function validateDayPlan(plan: DayPlan): DayPlanError[] {
  const limit = latestEnd(plan.date);
  if (limit === null) return ['sundayIsFree'];

  const errors: DayPlanError[] = [];
  if (!ALLOWED_DAY_STARTS.includes(plan.start)) errors.push('startNotAllowed');
  if (!isValidRange(plan)) errors.push('endBeforeStart');
  if (plan.end > limit) errors.push('endTooLate');

  if (weekdayOf(plan.date) === 6) {
    if (plan.break) errors.push('breakNotAllowed');
  } else if (!plan.break) {
    errors.push('breakMissing');
  } else if (!isValidRange(plan.break) || !contains(plan, plan.break)) {
    errors.push('breakInvalid');
  }
  return errors;
}

/**
 * Creates back-to-back lessons from the start of work. A lesson that would run
 * into the break or a block is skipped; the next one starts when that ends.
 */
export function generateSlots(
  plan: DayPlan,
  blocks: readonly Block[],
  lessonMinutes: number = DEFAULT_WORK_SETTINGS.lessonMinutes,
): TimeRange[] {
  if (!Number.isInteger(lessonMinutes) || lessonMinutes <= 0) {
    throw new RangeError(`Invalid lesson length: ${lessonMinutes}`);
  }
  const limit = latestEnd(plan.date);
  if (limit === null) return [];

  const workEnd = Math.min(plan.end, limit);
  const obstacles = [...(plan.break ? [plan.break] : []), ...blocksOn(plan.date, blocks)];
  const slots: TimeRange[] = [];
  let start = plan.start;
  while (start + lessonMinutes <= workEnd) {
    const slot = { start, end: start + lessonMinutes };
    const hits = obstacles.filter((obstacle) => overlaps(slot, obstacle));
    if (hits.length === 0) slots.push(slot);
    start = hits.length === 0 ? slot.end : Math.max(...hits.map((hit) => hit.end));
  }
  return slots;
}

/** Slots that are not taken by any of the given (still active) appointments. */
export function freeSlots(
  slots: readonly TimeRange[],
  date: LocalDate,
  appointments: readonly Appointment[],
): TimeRange[] {
  return slots.filter(
    (slot) => !appointments.some((other) => other.date === date && overlaps(slot, other)),
  );
}

export type PlacementConflict =
  | 'invalidRange'
  | 'outsideWorkingHours'
  | 'break'
  | 'blocked'
  | 'overlapsAppointment';

/**
 * Checks whether an appointment fits. An empty result means it does.
 * `appointments` must only contain active ones; the candidate itself is ignored.
 */
export function findConflicts(
  candidate: Appointment,
  plan: DayPlan | null,
  blocks: readonly Block[],
  appointments: readonly Appointment[],
): PlacementConflict[] {
  if (!isValidRange(candidate)) return ['invalidRange'];

  const conflicts: PlacementConflict[] = [];
  const limit = latestEnd(candidate.date);
  if (
    !plan ||
    plan.date !== candidate.date ||
    limit === null ||
    candidate.end > limit ||
    !contains(plan, candidate)
  ) {
    conflicts.push('outsideWorkingHours');
  }
  if (plan?.date === candidate.date && plan.break && overlaps(candidate, plan.break)) {
    conflicts.push('break');
  }
  if (blocksOn(candidate.date, blocks).some((block) => overlaps(candidate, block))) {
    conflicts.push('blocked');
  }
  const isTaken = appointments.some(
    (other) =>
      other.id !== candidate.id && other.date === candidate.date && overlaps(candidate, other),
  );
  if (isTaken) conflicts.push('overlapsAppointment');
  return conflicts;
}

/** Appointments on the plan's day that no longer fit after changing the plan or its blocks. */
export function findAffectedAppointments(
  plan: DayPlan,
  blocks: readonly Block[],
  appointments: readonly Appointment[],
): Appointment[] {
  return appointments.filter(
    (appointment) =>
      appointment.date === plan.date && findConflicts(appointment, plan, blocks, []).length > 0,
  );
}

export function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function contains(outer: TimeRange, inner: TimeRange): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

function isValidRange({ start, end }: TimeRange): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= END_OF_DAY && start < end;
}

function blocksOn(date: LocalDate, blocks: readonly Block[]): Block[] {
  return blocks.filter((block) => block.date === date);
}

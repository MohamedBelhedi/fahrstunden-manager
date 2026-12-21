import { planFor, studentName } from '../data/planning';
import type { AppData, StoredAppointment, StoredBlock } from '../data/schema';
import { freeSlots, generateSlots, type DayPlan, type TimeRange } from '../domain/schedule';
import type { LocalDate } from '../domain/time';

export type TimelineEntry = TimeRange &
  (
    | { kind: 'free' }
    | { kind: 'break' }
    | { kind: 'block'; block: StoredBlock }
    | { kind: 'appointment'; appointment: StoredAppointment; studentName: string }
  );

export interface DayView {
  plan: DayPlan;
  blocks: StoredBlock[];
  confirmed: StoredAppointment[];
  timeline: TimelineEntry[];
}

export function buildDayView(data: AppData, date: LocalDate): DayView | null {
  const plan = planFor(data, date);
  if (!plan) return null;
  const blocks = data.blocks.filter((block) => block.date === date);
  const confirmed = data.appointments.filter((a) => a.date === date && a.status === 'confirmed');
  const free = freeSlots(generateSlots(plan, blocks, data.settings.work.lessonMinutes), date, confirmed);

  const timeline: TimelineEntry[] = [
    ...free.map((slot) => ({ kind: 'free' as const, ...slot })),
    ...(plan.break ? [{ kind: 'break' as const, ...plan.break }] : []),
    ...blocks.map((block) => ({ kind: 'block' as const, start: block.start, end: block.end, block })),
    ...confirmed.map((appointment) => ({
      kind: 'appointment' as const,
      start: appointment.start,
      end: appointment.end,
      appointment,
      studentName: studentName(data, appointment.studentId),
    })),
  ];
  timeline.sort((a, b) => a.start - b.start || a.end - b.end);
  return { plan, blocks, confirmed, timeline };
}

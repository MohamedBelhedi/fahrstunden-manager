import { berlinToInstant, HOUR_MS, type LocalDate, type Minutes } from './time';

export const FREE_CANCELLATION_HOURS = 24;

export type CancellationResult = 'free' | 'chargeable' | 'tooLate';

export interface CancellableAppointment {
  date: LocalDate;
  start: Minutes;
  /** Moved by the instructor: free to cancel until it starts. */
  movedByInstructor: boolean;
}

/**
 * Decides whether a cancellation costs money. For the instructor `arrivedAt` is
 * the time the message arrived; the student view passes the current time as a preview.
 */
export function classifyCancellation(
  appointment: CancellableAppointment,
  arrivedAt: number,
): CancellationResult {
  if (!Number.isFinite(arrivedAt)) throw new RangeError('Invalid arrival time');
  const remaining = berlinToInstant(appointment.date, appointment.start) - arrivedAt;
  if (remaining <= 0) return 'tooLate';
  if (appointment.movedByInstructor) return 'free';
  return remaining >= FREE_CANCELLATION_HOURS * HOUR_MS ? 'free' : 'chargeable';
}

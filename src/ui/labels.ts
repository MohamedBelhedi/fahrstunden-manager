import type { TimeRange } from '../domain/schedule';
import { formatDate, formatTime, instantToBerlin } from '../domain/time';

export const rangeLabel = ({ start, end }: TimeRange) => `${formatTime(start)}–${formatTime(end)}`;

/** "21.12.2026, 09:00" */
export function timeLabel(instant: number): string {
  const { date, minutes } = instantToBerlin(instant);
  return `${formatDate(date)}, ${formatTime(minutes)}`;
}

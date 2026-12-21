import type { TimeRange } from '../domain/schedule';
import { formatTime } from '../domain/time';

export const rangeLabel = ({ start, end }: TimeRange) => `${formatTime(start)}–${formatTime(end)}`;

import { addDays, formatDate, instantToBerlin, mondayOf, upcomingWeek, weekNumber, type LocalDate } from '../domain/time';

interface WeekNavProps {
  monday: LocalDate;
  now: number;
  onChange: (monday: LocalDate) => void;
}

export function WeekNav({ monday, now, onChange }: WeekNavProps) {
  const upcoming = upcomingWeek(now);
  const isCurrent = monday === mondayOf(instantToBerlin(now).date);
  return (
    <>
      <div className="week-nav">
        <button type="button" aria-label="Vorige Woche" onClick={() => onChange(addDays(monday, -7))}>‹</button>
        <div>
          <strong>{monday === upcoming ? 'Kommende Woche' : isCurrent ? 'Diese Woche' : `KW ${weekNumber(monday)}`}</strong>
          <span>KW {weekNumber(monday)}, {formatDate(monday)} bis {formatDate(addDays(monday, 5))}</span>
        </div>
        <button type="button" aria-label="Nächste Woche" onClick={() => onChange(addDays(monday, 7))}>›</button>
      </div>
      {monday !== upcoming && (
        <button type="button" onClick={() => onChange(upcoming)}>Zur kommenden Woche</button>
      )}
    </>
  );
}

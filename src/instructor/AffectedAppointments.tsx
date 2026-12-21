import type { AppData, StoredAppointment } from '../data/schema';
import { studentName } from '../data/planning';
import { rangeLabel } from '../ui/labels';

export function AffectedAppointments({ data, affected }: { data: AppData; affected: readonly StoredAppointment[] }) {
  if (affected.length === 0) return null;
  return (
    <div className="warning" role="alert">
      <strong>Achtung: Diese festen Termine fallen aus</strong>
      <ul>
        {affected.map((appointment) => (
          <li key={appointment.id}>
            {rangeLabel(appointment)} {studentName(data, appointment.studentId)}
          </li>
        ))}
      </ul>
      <p>Die Absage ist für die Schüler kostenlos. Für jeden wird eine Nachricht vorbereitet.</p>
    </div>
  );
}

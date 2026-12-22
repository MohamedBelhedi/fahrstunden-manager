import { studentName } from '../data/planning';
import type { AppData, StoredAppointment } from '../data/schema';
import { liftCharge, setSettled } from '../data/sending';
import { useAction } from '../ui/useAction';
import { timeLabel } from '../ui/labels';
import { wishLabel } from './RequestList';
import { UndoBar } from './UndoBar';

export function ChargesView({ data }: { data: AppData }) {
  const { busy, error, run } = useAction();
  const charges = data.appointments
    .filter((a) => a.chargeable)
    .sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start);
  const open = charges.filter((a) => !a.isSettled);
  const settled = charges.filter((a) => a.isSettled);

  const card = (appointment: StoredAppointment) => {
    const name = studentName(data, appointment.studentId);
    return (
      <li key={appointment.id} className="card" aria-label={`Absage von ${name}`}>
        <h2>{name}</h2>
        <p>Termin: {wishLabel(appointment)}</p>
        {appointment.cancelledAt !== null && <p className="muted">Absage kam an: {timeLabel(appointment.cancelledAt)}</p>}
        <div className="choices">
          <button type="button" disabled={busy} onClick={() => run(() => setSettled(name, appointment.id, !appointment.isSettled))}>
            {appointment.isSettled ? 'Wieder öffnen' : 'Erledigt'}
          </button>
          {!appointment.isSettled && (
            <button type="button" disabled={busy} onClick={() => run(() => liftCharge(name, appointment.id))}>Nicht berechnen</button>
          )}
        </div>
      </li>
    );
  };
  return (
    <>
      <p className="muted">
        Diese Absagen kamen weniger als 24 Stunden vor Beginn an. Die App merkt sie nur vor, Beträge und Zahlung regelst du
        selbst. „Nicht berechnen“ hebt die Markierung auf, zum Beispiel bei Krankheit.
      </p>
      {open.length === 0 && <p className="card">Keine offenen kostenpflichtigen Absagen.</p>}
      <ul className="people">{open.map(card)}</ul>
      {settled.length > 0 && (
        <details>
          <summary>Erledigt ({settled.length})</summary>
          <ul className="people">{settled.map(card)}</ul>
        </details>
      )}
      <UndoBar error={error} />
    </>
  );
}

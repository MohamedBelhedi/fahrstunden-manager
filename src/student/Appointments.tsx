import { useMemo, useState } from 'react';
import { classifyCancellation } from '../domain/cancellation';
import { formatDate, formatLongDate, formatTime } from '../domain/time';
import type { LinkedAppointment, StudentAppointments } from '../links/appointmentsLink';
import { encodeCancellation } from '../links/cancellationLink';
import { buildLink } from '../links/codec';
import { cancellationMessage } from '../messages/messages';
import { Dialog } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { ShareButtons } from '../ui/ShareButtons';
import { useNow } from '../ui/useNow';

export function Appointments({ student }: { student: StudentAppointments }) {
  const now = useNow();
  const [chosen, setChosen] = useState<LinkedAppointment | null>(null);
  return (
    <>
      <p>Hallo {student.firstName} {student.lastName}, das sind deine Termine:</p>
      {student.appointments.length === 0 && <p className="card">In diesem Link steht kein Termin.</p>}
      <ul className="people">
        {student.appointments.map((appointment) => {
          const cost = classifyCancellation(appointment, now);
          return (
            <li key={appointment.id} className="card" aria-label={formatLongDate(appointment.date)}>
              <h2>{formatLongDate(appointment.date)}</h2>
              <p>{rangeLabel(appointment)} Uhr</p>
              <p className="muted">
                {cost === 'tooLate' && 'Hat schon begonnen. Eine Absage ist nicht mehr möglich.'}
                {cost === 'chargeable' && 'Beginnt in weniger als 24 Stunden. Eine Absage ist kostenpflichtig.'}
                {cost === 'free' && (appointment.movedByInstructor
                  ? 'Von deinem Fahrlehrer verschoben. Du kannst bis zum Beginn kostenlos absagen.'
                  : 'Kostenlos absagen kannst du bis 24 Stunden vor Beginn.')}
              </p>
              {cost !== 'tooLate' && (
                <button type="button" aria-label={`${formatLongDate(appointment.date)}, ${formatTime(appointment.start)} absagen`} onClick={() => setChosen(appointment)}>
                  Absagen
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted">
        Dieser Link ändert sich nicht. Hast du schon abgesagt oder eine neuere Nachricht bekommen, gilt die neueste Nachricht.
      </p>
      {chosen && <CancelDialog student={student} appointment={chosen} now={now} onClose={() => setChosen(null)} />}
    </>
  );
}

interface CancelDialogProps {
  student: StudentAppointments;
  appointment: LinkedAppointment;
  now: number;
  onClose: () => void;
}

function CancelDialog({ student, appointment, now, onClose }: CancelDialogProps) {
  const [id] = useState(() => crypto.randomUUID());
  const [accepted, setAccepted] = useState<'free' | 'chargeable' | null>(null);
  // If the 24 hours run out while the dialog is open, the warning appears again.
  const cost = classifyCancellation(appointment, now);
  const { studentId, firstName, lastName, phone } = student;
  const text = useMemo(() => {
    const link = buildLink('c', encodeCancellation({ id, studentId, appointmentId: appointment.id }));
    return cancellationMessage(`${firstName} ${lastName}`, appointment, cost === 'chargeable', link);
  }, [id, studentId, firstName, lastName, appointment, cost]);

  if (cost === 'tooLate') {
    return (
      <Dialog title="Absage nicht mehr möglich" onClose={onClose}>
        <p>Der Termin hat schon begonnen. Melde dich direkt bei deinem Fahrlehrer.</p>
        <div className="actions"><button type="button" onClick={onClose}>Schließen</button></div>
      </Dialog>
    );
  }
  if (accepted !== cost) {
    const isChargeable = cost === 'chargeable';
    return (
      <Dialog key={cost} title={isChargeable ? 'Absage kostenpflichtig' : 'Termin absagen?'} onClose={onClose}>
        <p>
          {isChargeable
            ? `Dein Termin am ${formatDate(appointment.date)} um ${formatTime(appointment.start)} beginnt in weniger als 24 Stunden. Wenn du jetzt absagst, wird dir die Fahrstunde berechnet.`
            : `Dein Termin am ${formatDate(appointment.date)} um ${formatTime(appointment.start)}. Die Absage ist kostenlos.`}
        </p>
        <div className="actions">
          <button type="button" className="primary" onClick={onClose}>Termin behalten</button>
          <button type="button" onClick={() => setAccepted(cost)}>{isChargeable ? 'Kostenpflichtig absagen' : 'Kostenlos absagen'}</button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog key="message" title="Nachricht an deinen Fahrlehrer" onClose={onClose}>
      <div className="notice" role="status">
        <p><strong>Die Absage gilt erst, wenn du die Nachricht abgeschickt hast.</strong></p>
        <p>Entscheidend ist, wann sie bei deinem Fahrlehrer ankommt.</p>
      </div>
      <p className="message">{text}</p>
      <ShareButtons text={text} phone={phone} />
      <div className="actions"><button type="button" onClick={onClose}>Schließen</button></div>
    </Dialog>
  );
}

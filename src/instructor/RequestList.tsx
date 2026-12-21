import { countInWeek, setRequestStatus, studentName, wishStatus, type WishStatus } from '../data/planning';
import type { AppData, StoredRequest } from '../data/schema';
import { formatDate, instantToBerlin, weekdayName, type LocalDate } from '../domain/time';
import { slotKey, type Slot } from '../links/slots';
import { ErrorText } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { problemList } from '../ui/problems';
import { useAction } from '../ui/useAction';
import { Handle } from './Handle';
import type { StartDrag } from './useDrag';

interface RequestListProps {
  data: AppData;
  weekId: LocalDate;
  now: number;
  busy: boolean;
  onPlace: (studentId: string, slot: Slot) => void;
  onDrag: StartDrag;
}

export function RequestList({ data, weekId, now, busy, onPlace, onDrag }: RequestListProps) {
  const { busy: isSaving, error, run } = useAction();
  const requests = data.requests.filter((r) => r.weekId === weekId).sort((a, b) => a.receivedAt - b.receivedAt);
  const open = requests.filter((r) => r.status === 'open');
  const done = requests.filter((r) => r.status === 'done');
  const setStatus = (request: StoredRequest, status: StoredRequest['status']) =>
    run(() => setRequestStatus(studentName(data, request.studentId), request.id, status));

  return (
    <>
      <h2>Offene Wünsche ({open.length})</h2>
      {open.length === 0 && <p className="card">Für diese Woche gibt es keine offenen Wünsche.</p>}
      <ul className="people requests">
        {open.map((request) => {
          const { studentId } = request;
          const name = studentName(data, studentId);
          const count = countInWeek(data.appointments, studentId, weekId);
          return (
            <li key={request.id} className="card" aria-label={`Wünsche von ${name}`}>
              <h3>{name}</h3>
              <p className="muted">
                {count} von {data.settings.maxPerWeek} Terminen fest · übernommen am{' '}
                {formatDate(instantToBerlin(request.receivedAt).date)}
              </p>
              <ul className="wishes">
                {request.slots.map((slot) => {
                  const status = wishStatus(data, studentId, slot, now);
                  return (
                    <li key={slotKey(slot)}>
                      {status.kind !== 'fixed' && (
                        <Handle
                          symbol="⠿" title="Auf einen freien Termin ziehen" onDrag={onDrag}
                          source={{ kind: 'wish', studentId, name, slot }}
                        />
                      )}
                      <span>
                        {wishLabel(slot)}
                        <WishNote data={data} status={status} />
                      </span>
                      {status.kind === 'possible' && (
                        <button
                          type="button" className="small" disabled={busy}
                          aria-label={`${name}: ${wishLabel(slot)} fest eintragen`}
                          onClick={() => onPlace(studentId, slot)}
                        >
                          Eintragen
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button type="button" aria-label={`Wünsche von ${name} erledigt`} disabled={isSaving} onClick={() => setStatus(request, 'done')}>
                Erledigt
              </button>
            </li>
          );
        })}
      </ul>
      <ErrorText text={error} />
      {done.length > 0 && (
        <details>
          <summary>Erledigte Wünsche ({done.length})</summary>
          <ul className="wishes">
            {done.map((request) => (
              <li key={request.id}>
                <span>
                  {studentName(data, request.studentId)}
                  <small>{request.slots.map(wishLabel).join('; ')}</small>
                </span>
                <button type="button" className="small" disabled={isSaving} onClick={() => setStatus(request, 'open')}>
                  Wieder öffnen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** "Montag 21.12.2026, 08:00–09:00" */
export const wishLabel = (slot: Slot) => `${weekdayName(slot.date)} ${formatDate(slot.date)}, ${rangeLabel(slot)}`;

export function WishNote({ data, status }: { data: AppData; status: WishStatus }) {
  switch (status.kind) {
    case 'fixed':
      return <small>✓ Fest eingetragen</small>;
    case 'impossible':
      return <small className="error">✕ Nicht mehr möglich: {problemList(status.problems)}</small>;
    case 'possible':
      return status.rivals.length > 0 ? (
        <small className="contested">⚠ Auch gewünscht von {status.rivals.map((id) => studentName(data, id)).join(', ')}</small>
      ) : null;
  }
}

import { useEffect, useMemo, useState } from 'react';
import {
  importReplies, matchStudents, openRequestsOf, studentName, wishStatus, type RequestImport,
} from '../data/planning';
import type { AppData } from '../data/schema';
import { acceptWish, discardMessage, markSent } from '../data/sending';
import { useAppData } from '../data/useAppData';
import { formatDate, isWeekOver, weekNumber } from '../domain/time';
import { decodeRequest, type SlotRequest } from '../links/requestLink';
import { slotKey } from '../links/slots';
import { Page } from '../Page';
import { saveRole } from '../start/startMemory';
import { InvalidLink } from '../student/InvalidLink';
import { useAction } from '../ui/useAction';
import { useNow } from '../ui/useNow';
import { OpenMessage } from './OutboxView';
import { PasteDialog } from './PasteDialog';
import { WishNote, wishLabel } from './RequestList';
import { UndoBar } from './UndoBar';

const NEW_STUDENT = 'new';
const toStart = () => { window.location.hash = '#/uebersicht'; };

/** The short way for one reply: see the wishes, tap a time, send the confirmation. */
export function AcceptPage({ kind, payload }: { kind: 'request' | 'cancellation'; payload: string }) {
  const state = useAppData();
  const now = useNow();
  const result = useMemo(() => (kind === 'request' ? decodeRequest(payload) : null), [kind, payload]);
  useEffect(() => saveRole('instructor'), []);
  if (result && !result.ok) return <InvalidLink reason={result.reason} />;

  return (
    <Page title={kind === 'request' ? 'Termin eintragen' : 'Absage übernehmen'}>
      {state.status === 'loading' && <p>Daten werden geladen …</p>}
      {state.status === 'failed' && (
        <p className="card" role="alert">Die Daten konnten nicht geladen werden. Schließe die App und öffne sie neu.</p>
      )}
      {state.status === 'ready' && result?.ok && <AcceptRequest data={state.data} request={result.value} now={now} />}
      {state.status === 'ready' && kind === 'cancellation' && (
        <PasteDialog data={state.data} now={now} initialText={`#c=${payload}`} onClose={toStart} onImported={toStart} />
      )}
      <p><a href="#/uebersicht">Zur Startseite</a></p>
    </Page>
  );
}

function AcceptRequest({ data, request, now }: { data: AppData; request: SlotRequest; now: number }) {
  const { busy, error, run } = useAction();
  const matches = matchStudents(data, request);
  const [choice, setChoice] = useState<string | null>(null);
  const [mayReplace, setMayReplace] = useState(false);

  const stored = data.requests.find((known) => known.id === request.id);
  // Several students with this name: the instructor has to choose.
  const suggested = matches.length === 0 ? NEW_STUDENT : matches.length === 1 ? matches[0]!.id : '';
  const student = stored?.studentId ?? choice ?? suggested;
  const name = stored ? studentName(data, stored.studentId) : `${request.firstName} ${request.lastName}`;
  const previous = stored ? [] : openRequestsOf(data, student, request.weekId);
  const isReady = student !== '' && (previous.length === 0 || mayReplace) && !busy;

  const wishes = request.slots.map((slot) => ({ slot, status: wishStatus(data, student, slot, now) }));
  const isFixed = wishes.some(({ status }) => status.kind === 'fixed');
  const message = data.outbox.find(
    (m) => m.type === 'confirmation' && m.sentAt === null && m.studentId === student && m.weekId === request.weekId,
  );
  const item: RequestImport = {
    request, studentId: student === NEW_STUDENT ? null : student, replaceConfirmed: previous.length > 0 && mayReplace,
  };

  if (!stored && isWeekOver(request.weekId, now)) {
    return <p className="card">Diese Woche ist vorbei. Die Wünsche von {name} werden nicht mehr übernommen.</p>;
  }
  return (
    <>
      <section className="card entry" aria-label={`Wünsche von ${name}`}>
        <h2>{name}</h2>
        <p className="muted">KW {weekNumber(request.weekId)}, Woche ab {formatDate(request.weekId)}</p>
        {!stored && (
          <>
            <p>Passt der Name zum Absender in WhatsApp? Links lassen sich fälschen.</p>
            {matches.length !== 1 && (
              <label className="field">
                {matches.length === 0 ? 'Neuer Name' : 'Name mehrfach vorhanden. Wer ist das?'}
                <select value={student} onChange={(event) => setChoice(event.target.value)}>
                  {matches.length > 1 && <option value="">Bitte wählen</option>}
                  <option value={NEW_STUDENT}>Neu anlegen: {name}</option>
                  {[...data.students].sort((a, b) => a.lastName.localeCompare(b.lastName, 'de')).map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.firstName} {option.lastName}{option.active ? '' : ' (inaktiv)'}{option.phone && `, ${option.phone}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {previous.length > 0 && (
              <div className="warning">
                <p>
                  <strong>Es gibt schon offene Wünsche:</strong>{' '}
                  {previous.flatMap((old) => old.slots).map(wishLabel).join('; ')}. Feste Termine bleiben in jedem Fall.
                </p>
                <label className="choice wide">
                  <input type="checkbox" checked={mayReplace} onChange={(event) => setMayReplace(event.target.checked)} />
                  Offene Wünsche durch diese ersetzen
                </label>
              </div>
            )}
          </>
        )}
        <h3>{isFixed ? 'Wünsche' : 'Tippe auf die Uhrzeit, die du vergeben willst:'}</h3>
        <ul className="accept">
          {wishes.map(({ slot, status }) => (
            <li key={slotKey(slot)}>
              {status.kind === 'possible' ? (
                <button
                  type="button" className={isFixed ? undefined : 'primary'} disabled={!isReady}
                  onClick={() => run(() => acceptWish(name, item, slot))}
                >
                  {wishLabel(slot)} {isFixed ? 'auch eintragen' : 'eintragen'}
                </button>
              ) : (
                <strong>{wishLabel(slot)}</strong>
              )}
              <WishNote data={data} status={status} />
            </li>
          ))}
        </ul>
        {!stored && (
          <button type="button" disabled={!isReady} onClick={() => run(async () => { await importReplies([item]); toStart(); })}>
            Nur speichern, später entscheiden
          </button>
        )}
      </section>

      {message && (
        <section aria-label="Bestätigung">
          <h2>Jetzt Bescheid geben</h2>
          <ul className="people">
            <OpenMessage
              key={message.id} data={data} message={message} now={now} busy={busy}
              onSent={(text) => run(() => markSent(message.id, text))}
              onDiscard={() => run(() => discardMessage(message.id))}
            />
          </ul>
        </section>
      )}
      {!message && isFixed && <p className="card" role="status"><strong>✓ Der Termin steht im Plan.</strong> Hier ist nichts mehr zu tun.</p>}
      <UndoBar error={error} />
    </>
  );
}

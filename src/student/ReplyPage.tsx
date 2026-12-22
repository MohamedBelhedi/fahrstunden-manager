import { useMemo, useState } from 'react';
import { formatDate, weekNumber } from '../domain/time';
import { AcceptPage } from '../instructor/AcceptPage';
import { wishLabel } from '../instructor/RequestList';
import { LegalFooter } from '../legal/LegalFooter';
import { decodeRequest } from '../links/requestLink';
import { slotKey } from '../links/slots';
import { Page } from '../Page';
import { mayMissAppData } from '../start/device';
import { loadRole } from '../start/startMemory';

type CopyState = 'idle' | 'copied' | 'failed';
interface ReplyProps {
  kind: 'request' | 'cancellation';
  payload: string;
}

/** Instructors get straight to accepting the reply, unless this browser may not hold their plan. */
export function ReplyPage(props: ReplyProps) {
  const [canAccept] = useState(() => loadRole() === 'instructor' && !mayMissAppData());
  return canAccept ? <AcceptPage {...props} /> : <ReplyHint {...props} />;
}

function ReplyHint({ kind, payload }: ReplyProps) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [mayBeWrongBrowser] = useState(mayMissAppData);
  const request = useMemo(() => {
    const result = kind === 'request' ? decodeRequest(payload) : null;
    return result?.ok ? result.value : null;
  }, [kind, payload]);
  const link = window.location.href;
  const isRequest = kind === 'request';
  const acceptHref = `#/${isRequest ? 'eintragen' : 'absage'}=${payload}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <>
      <Page title={isRequest ? 'Antwort mit Wunschterminen' : 'Absage eines Termins'}>
        <div className="notice">
          <p><strong>{isRequest ? 'Noch nicht eingetragen.' : 'Noch nicht übernommen.'}</strong></p>
        </div>
        {request && (
          <section className="card" aria-label="Wünsche">
            <h2>{request.firstName} {request.lastName}</h2>
            <p className="muted">KW {weekNumber(request.weekId)}, Woche ab {formatDate(request.weekId)}</p>
            <ul>{request.slots.map((slot) => <li key={slotKey(slot)}>{wishLabel(slot)}</li>)}</ul>
          </section>
        )}
        <section className="card" aria-label="Für Schüler">
          <h2>Du bist Schüler?</h2>
          <p>Schick die ganze Nachricht mit diesem Link an deinen Fahrlehrer. Er bekommt sie nicht automatisch.</p>
        </section>
        <section className="card" aria-label="Für den Fahrlehrer">
          <h2>Du bist Fahrlehrer?</h2>
          {mayBeWrongBrowser ? (
            <p>
              Auf dem iPhone kennt der Browser die Daten deiner installierten App nicht. Kopiere den Link, öffne die App und
              tippe unter „Start“ auf „Antwort aus WhatsApp einfügen“.
            </p>
          ) : (
            <>
              <p><a className="button" href={acceptHref}>{isRequest ? 'Termin eintragen' : 'Absage übernehmen'}</a></p>
              <p>
                Planst du in einem anderen Browser oder auf einem anderen Gerät? Dann kopiere den Link und füge ihn dort unter
                „Start“ ein.
              </p>
            </>
          )}
          <button type="button" className={mayBeWrongBrowser ? 'primary' : undefined} onClick={() => void copyLink()}>
            Link kopieren
          </button>
          <p role="status">
            {copyState === 'copied' && 'Link kopiert.'}
            {copyState === 'failed' && 'Kopieren hat nicht geklappt. Markiere den Link und kopiere ihn selbst:'}
          </p>
          {copyState === 'failed' && <textarea readOnly rows={4} value={link} aria-label="Link" />}
          {mayBeWrongBrowser && <p>Du nutzt keine installierte App und planst hier im Browser? <a href={acceptHref}>Hier übernehmen</a></p>}
        </section>
      </Page>
      <LegalFooter />
    </>
  );
}

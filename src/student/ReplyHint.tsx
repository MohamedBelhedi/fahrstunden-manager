import { useMemo, useState } from 'react';
import { formatDate, weekNumber } from '../domain/time';
import { wishLabel } from '../instructor/RequestList';
import { LegalFooter } from '../legal/LegalFooter';
import { decodeRequest } from '../links/requestLink';
import { slotKey } from '../links/slots';
import { Page } from '../Page';
import { loadRole } from '../start/startMemory';

type CopyState = 'idle' | 'copied' | 'failed';

/** Reply links are never imported here: on iOS the browser and the installed app have separate storage. */
export function ReplyHint({ kind, payload }: { kind: 'request' | 'cancellation'; payload: string }) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [isInstructor] = useState(() => loadRole() === 'instructor');
  const request = useMemo(() => {
    const result = kind === 'request' ? decodeRequest(payload) : null;
    return result?.ok ? result.value : null;
  }, [kind, payload]);
  const link = window.location.href;
  const isRequest = kind === 'request';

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
          <p>Durch das Öffnen dieses Links wird nichts gespeichert.</p>
        </div>
        {request && (
          <section className="card" aria-label="Wünsche">
            <h2>{request.firstName} {request.lastName}</h2>
            <p className="muted">KW {weekNumber(request.weekId)}, Woche ab {formatDate(request.weekId)}</p>
            <ul>{request.slots.map((slot) => <li key={slotKey(slot)}>{wishLabel(slot)}</li>)}</ul>
          </section>
        )}
        <section className="card" aria-label="Für den Fahrlehrer">
          <h2>Du bist Fahrlehrer?</h2>
          <ol>
            <li>Kopiere den Link.</li>
            <li>Öffne deine App und tippe unter „Wünsche“ auf „Nachricht einfügen“.</li>
            <li>Prüfe die Vorschau und übernimm die Nachricht.</li>
            {isRequest && <li>Tippe beim passenden Wunsch auf „Eintragen“. Erst dann steht der Termin im Plan.</li>}
          </ol>
          <button type="button" className="primary" onClick={() => void copyLink()}>
            Link kopieren
          </button>
          <p role="status">
            {copyState === 'copied' && 'Link kopiert.'}
            {copyState === 'failed' && 'Kopieren hat nicht geklappt. Markiere den Link und kopiere ihn selbst:'}
          </p>
          {copyState === 'failed' && <textarea readOnly rows={4} value={link} aria-label="Link" />}
          {isInstructor && (
            <p>Planst du hier im Browser statt in der installierten App? <a href="#/wuensche">Weiter zu „Wünsche“</a></p>
          )}
        </section>
        <section className="card" aria-label="Für Schüler">
          <h2>Du bist Schüler?</h2>
          <p>Schick die ganze Nachricht mit diesem Link an deinen Fahrlehrer. Er bekommt sie nicht automatisch.</p>
        </section>
      </Page>
      <LegalFooter />
    </>
  );
}

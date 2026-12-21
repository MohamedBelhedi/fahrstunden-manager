import { useState } from 'react';
import { Page } from '../Page';
import { LegalFooter } from '../legal/LegalFooter';

type CopyState = 'idle' | 'copied' | 'failed';

/** Reply links are never imported here: on iOS the browser and the installed app have separate storage. */
export function ReplyHint({ kind }: { kind: 'request' | 'cancellation' }) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const link = window.location.href;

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
      <Page title={kind === 'request' ? 'Antwort mit Wunschterminen' : 'Absage eines Termins'}>
        <div className="card">
          <p>
            Dieser Link ist für den Fahrlehrer. Hier wird nichts gespeichert. Kopiere den Link und
            füge ihn in der App unter „Wünsche“ bei „Nachricht einfügen“ ein.
          </p>
          <button type="button" className="primary" onClick={() => void copyLink()}>
            Link kopieren
          </button>
          <p role="status">
            {copyState === 'copied' && 'Link kopiert.'}
            {copyState === 'failed' && 'Kopieren hat nicht geklappt. Markiere den Link und kopiere ihn selbst:'}
          </p>
          {copyState === 'failed' && <textarea readOnly rows={4} value={link} aria-label="Link" />}
        </div>
      </Page>
      <LegalFooter />
    </>
  );
}

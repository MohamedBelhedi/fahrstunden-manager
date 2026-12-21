import { LegalFooter } from '../legal/LegalFooter';
import type { LinkErrorReason } from '../links/codec';
import { Page } from '../Page';

const TEXTS: Record<LinkErrorReason, string> = {
  broken:
    'Der Link ist unvollständig oder beschädigt. Öffne ihn noch einmal direkt aus der Nachricht oder bitte deinen Fahrlehrer um einen neuen Link.',
  unknownVersion:
    'Der Link passt nicht zu dieser Version der App. Lade die Seite neu. Hilft das nicht, bitte deinen Fahrlehrer um einen neuen Link.',
};

export function InvalidLink({ reason = 'broken' }: { reason?: LinkErrorReason }) {
  return (
    <>
      <Page title="Link nicht lesbar">
        <p className="card">{TEXTS[reason]}</p>
      </Page>
      <LegalFooter />
    </>
  );
}

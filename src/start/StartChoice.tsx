import { LegalFooter } from '../legal/LegalFooter';
import { Page } from '../Page';

export function StartChoice() {
  return (
    <>
      <Page title="Wer bist du?">
        <p>Die App merkt sich deine Wahl auf diesem Gerät.</p>
        <ul className="menu">
          <li><a href="#/meine-termine">Ich bin Fahrschüler</a></li>
          <li><a href="#/uebersicht">Ich bin Fahrlehrer</a></li>
        </ul>
      </Page>
      <LegalFooter />
    </>
  );
}

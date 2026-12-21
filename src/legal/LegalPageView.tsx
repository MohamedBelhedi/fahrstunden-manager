import type { LegalPage } from '../routing/route';
import { Page } from '../Page';

export function LegalPageView({ page }: { page: LegalPage }) {
  return (
    <Page title={page === 'datenschutz' ? 'Datenschutz' : 'Impressum'}>
      <div className="card">{page === 'datenschutz' ? <Privacy /> : <Imprint />}</div>
      <button type="button" onClick={goBack}>Zurück</button>
    </Page>
  );
}

// Going back in history keeps the student's link; a fixed target would lose it.
function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = '#/';
}

function ExternalLink({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function Address() {
  return (
    <p>
      BrainWaveTech AI<br />
      Inhaber: Mohamed Belhedi<br />
      Händelstraße 6<br />
      32427 Minden<br />
      Deutschland
    </p>
  );
}

const Mail = () => <p>E-Mail: <a href="mailto:info@brainwavetechai.com">info@brainwavetechai.com</a></p>;

function Privacy() {
  return (
    <>
      <p>Stand: Dezember 2026</p>

      <h2>1. Verantwortlicher</h2>
      <p>Verantwortlich für diese Website ist:</p>
      <Address />
      <Mail />

      <h2>2. Das Wichtigste in Kürze</h2>
      <ul>
        <li>Die App hat keinen eigenen Server, kein Benutzerkonto und keine Datenbank im Internet.</li>
        <li>Was du einträgst, bleibt auf deinem Gerät, bis du selbst eine Nachricht, einen Link oder ein Backup weitergibst.</li>
        <li>Es gibt keine Cookies, kein Tracking, keine Analyse-Werkzeuge und keine Werbung.</li>
        <li>Wir haben keinen Zugriff auf die Daten, die du in der App einträgst.</li>
      </ul>

      <h2>3. Hosting bei GitHub Pages</h2>
      <p>
        Die Dateien der App werden über GitHub Pages ausgeliefert. Anbieter ist die GitHub, Inc., 88 Colin P. Kelly Jr.
        Street, San Francisco, CA 94107, USA. Beim Aufruf der Seite verarbeitet GitHub technisch notwendige Daten,
        insbesondere deine IP-Adresse, und speichert diese laut eigenen Angaben zur Sicherheit und Stabilität des Dienstes.
        Der Teil eines Links hinter dem Zeichen # wird dabei nicht an GitHub übertragen.
      </p>
      <p>
        Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Unser berechtigtes Interesse liegt in der sicheren und
        zuverlässigen Bereitstellung der App. GitHub ist nach dem EU-US Data Privacy Framework zertifiziert; die
        Übermittlung in die USA stützt sich auf den Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO).
      </p>
      <p>
        Weitere Informationen:{' '}
        <ExternalLink href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement">
          Datenschutzerklärung von GitHub
        </ExternalLink>
      </p>

      <h2>4. Daten auf dem Gerät</h2>
      <p>
        <strong>Fahrlehrer:</strong> Wochenplan, Sperrzeiten, Namen der Schüler, optional Telefonnummern und Notizen,
        Wünsche, Termine, Absagen und vorbereitete Nachrichten liegen nur im Speicher des Browsers (IndexedDB). Vergangene
        Termine, Wünsche und Nachrichten löscht die App nach einer einstellbaren Zeit, ohne Änderung nach 90 Tagen, beim
        nächsten Start. Offene kostenpflichtige Absagen bleiben, bis sie erledigt sind.
      </p>
      <p>
        <strong>Schüler:</strong> Vor- und Nachname werden im eigenen Browser gemerkt (localStorage), damit du sie nur einmal
        eintippen musst. Dort liegen auch der zuletzt geöffnete Wochen-Link und der letzte Link mit deinen festen Terminen,
        damit du sie auf der Startseite wiederfindest.
      </p>
      <p>
        Außerdem merkt sich die App, ob du sie als Fahrlehrer oder als Schüler öffnest.
      </p>
      <p>
        Für die Offline-Nutzung werden zusätzlich die Programmdateien der App gespeichert. Diese enthalten keine Daten von
        Nutzern. Du kannst alles jederzeit löschen, indem du die App entfernst oder die Website-Daten im Browser löschst.
      </p>
      <p>Für die Daten seiner Schüler ist der jeweilige Fahrlehrer oder die Fahrschule selbst datenschutzrechtlich verantwortlich.</p>

      <h2>5. Links und Nachrichten</h2>
      <p>
        Links enthalten Daten: Der Wochen-Link enthält freie Termine, Sperrzeiten und die Telefonnummer des Fahrlehrers, aber
        keine Schülernamen. Antworten und persönliche Termin-Links enthalten Name und Termine des Schülers. Die Daten sind
        nicht verschlüsselt. Wer einen solchen Link hat, kann sie lesen. Gib persönliche Links deshalb nicht weiter.
      </p>
      <p>
        Du verschickst Nachrichten selbst über den Messenger, den du wählst. Tippst du auf „Mit WhatsApp senden“, werden der
        Text und, falls bekannt, die Telefonnummer des Empfängers an WhatsApp übergeben. Dafür gelten die
        Datenschutzregeln des jeweiligen Anbieters.
      </p>

      <h2>6. Backup</h2>
      <p>
        Eine Backup-Datei entsteht nur, wenn der Fahrlehrer sie selbst erstellt. Sie ist mit seinem Passwort verschlüsselt und
        verlässt das Gerät nur, wenn er sie selbst weitergibt.
      </p>

      <h2>7. Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der
        Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Wende dich dazu an die oben
        genannte E-Mail-Adresse. Geht es um deine Fahrstunden, wende dich an deinen Fahrlehrer, denn nur er hat diese Daten.
      </p>
      <p>
        Du hast außerdem das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren. Zuständig ist die
        Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW).
      </p>
    </>
  );
}

function Imprint() {
  return (
    <>
      <h2>Angaben gemäß § 5 DDG</h2>
      <Address />
      <h2>Kontakt</h2>
      <Mail />
      <h2>Hinweis zur App</h2>
      <p>
        Der Fahrstunden-Planer wird kostenlos und ohne Gewähr zur Verfügung gestellt. Alle Einträge werden ausschließlich auf
        dem Gerät des jeweiligen Nutzers gespeichert. Für die eingetragenen Daten ist jeder Nutzer selbst verantwortlich.
      </p>
    </>
  );
}

# Fahrstunden-Planer (PWA ohne Server)

Projektanweisung für Claude Code. Lies die Datei ganz, bevor du Code schreibst.

## 1. Ziel

Eine PWA, mit der ein Fahrlehrer die Fahrstunden der **kommenden Woche** plant. Ausgewählte Fahrschüler bekommen am Freitagabend einen Link, wählen Wunschtermine und schicken sie per Messenger zurück. Der Fahrlehrer sortiert und bestätigt.

**Grundsatz: kein Backend.** Kein Firebase, keine Datenbank, keine API, kein Login. Alle Daten liegen im Browser. Der Austausch läuft über Links und Texte, die Fahrlehrer und Schüler selbst per Messenger verschicken.

## 2. Arbeitsweise

- Arbeite die Phasen in Abschnitt 12 **einzeln** ab. Stoppe nach jeder Phase, zeige kurz das Ergebnis und warte auf mein OK.
- Mit `ANNAHME` markierte Werte sind Vorschläge. Baue sie als Einstellung, nicht fest im Code.
- Oberfläche auf Deutsch, Schüler werden geduzt. Code und Bezeichner auf Englisch.
- Schlage keinen Server vor, wenn etwas ohne nicht geht. Sag stattdessen, was nicht möglich ist.

## 3. Ablauf

1. **Planen:** Der Fahrlehrer prüft Beginn, Pause und Prüfungen der kommenden Woche.
2. **Teilen (Freitagabend):** „Woche teilen“ erzeugt einen Text mit Wochen-Link. Er enthält nur freie Termine und Sperrzeiten, keine Namen.
3. **Wünschen:** Der Schüler öffnet den Link, trägt Vor- und Nachnamen ein, wählt bis zu 3 Termine und schickt die fertige Nachricht an den Fahrlehrer.
4. **Übernehmen:** Der Fahrlehrer fügt die Nachricht in die App ein. Die App zeigt eine Vorschau und speichert die Wünsche.
5. **Sortieren:** Der Fahrlehrer verteilt die Termine.
6. **Bestätigen:** Die App erstellt pro Schüler eine Nachricht mit seinen festen Terminen und einem persönlichen Termin-Link.

Ein Wunsch ist **keine Buchung**. Das muss der Schüler vor und nach dem Senden klar sehen: „Deine Wunschtermine sind noch nicht fest. Du bekommst eine Bestätigung.“

## 4. Technik

- Vite, React, TypeScript (strict), `vite-plugin-pwa`
- IndexedDB über `idb`
- Hosting: GitHub Pages, Veröffentlichung per GitHub Actions
- Tests: Vitest, Playwright

Hinweise:

- `base` in Vite auf den Repository-Namen setzen. Routing nur über den Teil hinter `#`, damit GitHub Pages keine 404-Fehler liefert.
- Eine App mit zwei Bereichen: Links öffnen die Schüleransicht, sonst startet die Fahrlehreransicht. Schüler müssen nichts installieren.
- **iPhone:** Ein angetippter Link öffnet Safari und nicht die installierte App. Beide haben getrennte Speicher. Der Fahrlehrer übernimmt Nachrichten deshalb immer über **„Nachricht einfügen“** in der App. Öffnet er einen Antwort-Link im Browser, erscheint nur ein Hinweis mit Kopier-Button, dort wird nichts gespeichert.
- Beim Fahrlehrer die Installation auf dem Home-Bildschirm empfehlen und `navigator.storage.persist()` anfragen, damit der Browser die Daten nicht löscht.
- Die App hat kein Hintergrund-Push. Benachrichtigungen kommen über den Messenger.
- Teilen: Button für WhatsApp (`https://wa.me/`), Button für andere Apps (Web Share API) und „Text kopieren“ als Rückfall.
- Für Freitag eine wiederkehrende Kalender-Erinnerung als `.ics` zum Herunterladen anbieten.

## 5. Datenschutz und Sicherheit

| Daten | Browser Fahrlehrer | Browser Schüler | Link oder Nachricht |
|---|---|---|---|
| Wochenplan, freie Termine, Sperrzeiten | ja | ja | ja, ohne Namen |
| Name des Schülers | ja | nur der eigene | nur zwischen diesem Schüler und dem Fahrlehrer |
| Telefonnummer (optional), Notizen | ja | nein | nein |
| Telefonnummer des Fahrlehrers | ja | ja | ja, damit der Schüler antworten kann |

- Nutzdaten in Links stehen immer hinter `#`. Dieser Teil wird nicht an GitHub Pages übertragen.
- Keine Netzwerkanfragen außer an die eigenen statischen Dateien. Kein Analytics, keine externen Schriften, keine CDNs.
- Strenge Content Security Policy per Meta-Tag, `connect-src 'self'`.
- Links können verändert oder gefälscht werden. Jeden Import gegen ein Schema prüfen, Längen begrenzen, nur als Text anzeigen, nie als HTML. **Nichts ohne Vorschau und Bestätigung übernehmen.**
- Der Fahrlehrer soll in der Vorschau prüfen, ob Name und Absender im Messenger zusammenpassen.
- Backup als passwortverschlüsselte Datei exportieren und importieren (Web Crypto, AES-GCM, Schlüssel per PBKDF2). Nach 7 Tagen ohne Backup erinnern.
- Termine 90 Tage nach dem Datum lokal löschen, offene kostenpflichtige Absagen erst nach dem Erledigen. `ANNAHME`
- „Schüler löschen“ entfernt alle seine Daten.
- Keine echten Schülerdaten ins Repository, auch nicht in Tests.
- Alle Projekte unter `<name>.github.io` teilen sich denselben Browser-Speicher. Eindeutigen Datenbanknamen verwenden. Empfohlen ist eine eigene Subdomain für diese App.
- Seiten „Datenschutz“ und „Impressum“ als Platzhalter anlegen. Dort erwähnen: GitHub Pages verarbeitet IP-Adressen, Nachrichten laufen über den gewählten Messenger.

## 6. Arbeitszeiten und Termine

Zeitzone immer `Europe/Berlin`, unabhängig von der Einstellung des Handys. Sommerzeitwechsel beachten.

| Einstellung | Standard | Änderbar |
|---|---|---|
| Arbeitsbeginn | 08:00, umschaltbar auf 08:30 | pro Tag |
| Pause | 13:30–14:45 | pro Tag verschieben, verkürzen, verlängern |
| Ende Montag–Donnerstag | 18:00 `ANNAHME` | ja |
| Ende Freitag | **spätestens 17:30**, mit Pause | nur früher |
| Ende Samstag | **spätestens 13:00**, keine Pause | nur früher |
| Sonntag | frei | nein |
| Terminlänge | **60 Minuten** | vom Fahrlehrer pro Termin |

**Termine erzeugen:** Ab Arbeitsbeginn lückenlos 60-Minuten-Termine anlegen. Ein Termin darf weder in Pause oder Sperrzeit hineinragen noch nach Arbeitsende enden. Nach Pause oder Sperrzeit geht es direkt mit deren Ende weiter.

Erwartetes Ergebnis mit Standardwerten (als Unit-Test übernehmen):

| Tag | Beginn 08:00 | Beginn 08:30 |
|---|---|---|
| Mo–Do | 08:00, 09:00, 10:00, 11:00, 12:00, 14:45, 15:45, 16:45 | 08:30, 09:30, 10:30, 11:30, 12:30, 14:45, 15:45, 16:45 |
| Fr | 08:00, 09:00, 10:00, 11:00, 12:00, 14:45, 15:45 | 08:30, 09:30, 10:30, 11:30, 12:30, 14:45, 15:45 |
| Sa | 08:00, 09:00, 10:00, 11:00, 12:00 | 08:30, 09:30, 10:30, 11:30 |

Kollidiert eine Änderung mit festen Terminen, zuerst die betroffenen Termine anzeigen. Erst nach Bestätigung absagen (kostenlos) und Nachrichten vorbereiten.

## 7. Wünsche und Sortieren

**Schüler:**

- Vor- und Nachname sind Pflicht. Ohne beide ist „Senden“ gesperrt.
- Maximal **3 Termine pro Woche** auswählbar.
- Hinweis: „Andere wählen vielleicht denselben Termin. Dein Fahrlehrer entscheidet.“
- Nach Ende der Woche zeigt der Link: „Diese Woche ist vorbei.“

**Fahrlehrer:**

- „Nachricht einfügen“ akzeptiert auch mehrere Nachrichten auf einmal.
- Dieselbe Antwort zweimal einfügen erzeugt keine Doppelten. Eine neue Antwort desselben Schülers ersetzt nach Rückfrage seine offenen Wünsche. Feste Termine bleiben.
- Namen mit der lokalen Schülerliste abgleichen (Groß-/Kleinschreibung und Leerzeichen ignorieren). Unbekannter Name: „Neu anlegen“ oder „Bestehendem Schüler zuordnen“.
- Wollen mehrere denselben Termin, wird das deutlich markiert. Der Fahrlehrer entscheidet.
- Feste Termine selbst eintragen, per Drag-and-drop verschieben, tauschen, verlängern oder verkürzen. Zusätzlich Buttons, damit es ohne Ziehen geht.
- Überschneidungen und Termine in Pause, Sperrzeit oder nach Arbeitsende sind nicht möglich.
- Maximal 3 feste Termine pro Schüler und Woche. Rechtzeitig oder vom Fahrlehrer abgesagte zählen nicht, zu spät abgesagte zählen mit. `ANNAHME`
- Rückgängig-Funktion für die letzten Schritte.

## 8. Absagen

Der Schüler öffnet seinen persönlichen Termin-Link, wählt den Termin, tippt auf „Absagen“ und schickt die fertige Nachricht.

- **Mindestens 24 Stunden vor Beginn** (genau 24 Stunden zählt noch): kostenlos, einfache Bestätigung.
- **Weniger als 24 Stunden:** Warn-Modal, danach enthält die Nachricht den Hinweis „kostenpflichtig“.
- Nach Terminbeginn ist keine Absage mehr möglich.

Text des Modals:

> **Absage kostenpflichtig**
> Dein Termin am {Datum} um {Uhrzeit} beginnt in weniger als 24 Stunden. Wenn du jetzt absagst, wird dir die Fahrstunde berechnet.
> [Termin behalten] [Kostenpflichtig absagen]

„Termin behalten“ ist der hervorgehobene Button. Danach immer anzeigen: „Die Absage gilt erst, wenn du die Nachricht abgeschickt hast.“

**Entscheidend ist, wann die Nachricht beim Fahrlehrer ankam**, nicht die Uhr des Schülers. Beim Einfügen fragt die App: „Wann kam die Nachricht an?“ und berechnet daraus kostenlos oder kostenpflichtig.

Nach dem Übernehmen:

1. Der Termin ist frei.
2. Die App bereitet die Nachricht „Termin frei“ mit neuem Link vor. Er enthält nur die aktuell freien Termine.
3. Der Fahrlehrer verschickt sie und bestätigt den Schüler, der den Termin bekommt.

Verschiebt der Fahrlehrer einen festen Termin, darf der Schüler ihn bis zum Beginn kostenlos absagen. `ANNAHME`

Die App markiert nur. Sie nennt keine Beträge und wickelt keine Zahlung ab. Der Fahrlehrer sieht eine Liste der kostenpflichtigen Absagen und kann eine Markierung aufheben (z. B. bei Krankheit).

## 9. Prüfungen und Sperrzeiten

- Prüfungen sind am **Mittwoch oder Donnerstag**. Diese Tage haben einen Schnellknopf „Prüfung“.
- Ablauf: Tag antippen, Stunden oder ganzen Tag markieren, Vorschau, bestätigen.
- Schüler sehen die Zeit im Wochen-Link als „Prüfung“ und können sie nicht wählen.
- Die App bereitet eine Nachricht an alle vor und zusätzlich eine eigene für jeden Schüler, dessen fester Termin ausfällt.
- Andere Gründe (Urlaub, Krank, Sonstiges) an jedem Tag. Schüler sehen dann nur „nicht verfügbar“, der Grund steht nicht im Link.
- Schon verschickte Links ändern sich nicht. Kommt ein Wunsch für eine inzwischen gesperrte oder vergebene Zeit, markiert die Vorschau ihn als „nicht mehr möglich“.

## 10. Nachrichten

| Anlass | Empfänger | Text |
|---|---|---|
| Woche teilen | alle | „Die Termine für nächste Woche sind da. Wähle bis zu 3 Wunschtermine: {Link}“ |
| Wünsche | Fahrlehrer | „{Name}: Wunschtermine {Liste}. {Link}“ |
| Bestätigung | ein Schüler | „Deine festen Termine: {Liste}. Ansehen oder absagen: {Link}“ |
| Kein Termin möglich | ein Schüler | „Deine Wunschtermine sind leider vergeben. Noch frei: {Link}“ |
| Absage | Fahrlehrer | „{Name} sagt ab: {Datum}, {Uhrzeit} ({kostenlos/kostenpflichtig}). {Link}“ |
| Termin frei | alle | „Ein Termin ist frei: {Datum}, {Uhrzeit}. {Link}“ |
| Prüfung | alle | „Am {Datum} ist Prüfung. Von {von} bis {bis} sind keine Termine möglich.“ |
| Termin geändert | ein Schüler | „Dein Termin wurde geändert: vorher {alt}, jetzt {neu}. {Link}“ |
| Termin fällt aus | ein Schüler | „Dein Termin am {Datum} um {Uhrzeit} fällt aus. Er wird nicht berechnet.“ |

- Ansicht „Zu senden“: alle offenen Nachrichten als Liste. Nach dem Teilen hakt der Fahrlehrer sie selbst ab, weil die App nicht prüfen kann, ob wirklich gesendet wurde.
- Nachrichten an alle: in der App eine WhatsApp-Broadcast-Liste empfehlen statt einer Gruppe, damit Schüler die Nummern der anderen nicht sehen.
- Texte sind in den Einstellungen anpassbar.

## 11. Datenmodell

### IndexedDB (Fahrlehrer)

```text
settings      Standardzeiten, Terminlänge, maxPerWeek, Telefonnummer, Nachrichtentexte
days          date, startTime, endTime, breakStart, breakEnd
blocks        id, date, start, end, type: exam | unavailable, note
students      id, firstName, lastName, phone?, note?, active
requests      id, weekId, studentId, slots[], receivedAt, status: open | done
appointments  id, studentId, date, start, end, status: confirmed | cancelled_free |
              cancelled_late | cancelled_by_instructor, chargeable, movedByInstructor
outbox        id, type, studentId?, text, createdAt, sentAt?
```

### Links

```text
#w=…   Woche:    Version, Wochen-ID, freie Termine, Sperrzeiten, Telefonnummer Fahrlehrer
#r=…   Antwort:  Version, Antwort-ID, Wochen-ID, Name, gewählte Termine
#t=…   Termine:  Version, Schüler-ID, Name, feste Termine, Telefonnummer Fahrlehrer
#c=…   Absage:   Version, Absage-ID, Schüler-ID, Termin-ID
```

Format: kompaktes JSON, komprimiert, Base64URL. Jeder Link maximal 1.500 Zeichen. Unbekannte Version oder defekter Link: verständliche Fehlermeldung.

### Ansichten

- **Fahrlehrer:** Wochenkalender mit vollen Namen, Wünsche, Zu senden, Schüler, kostenpflichtige Absagen, Einstellungen und Backup.
- **Schüler:** Woche mit freien Terminen, Name und Auswahl („2 von 3 gewählt“), eigene feste Termine.
- Zuerst fürs Handy gestalten, große Tippflächen, Hell- und Dunkelmodus. Status nie nur über Farbe zeigen.

## 12. Phasen

1. **Gerüst:** Vite, PWA, GitHub Pages, Navigation, Test-Setup.
2. **Terminlogik:** reine Funktionen für Termine, Pause, Sperren, 24-Stunden-Frist, mit Unit-Tests.
3. **Fahrlehrer:** Wochenplanung, Pause verschieben, Prüfungen, Schülerliste, Backup.
4. **Wochen-Link und Schüleransicht:** Link erzeugen, Name, Auswahl, Nachricht.
5. **Übernehmen und Sortieren:** Nachricht einfügen, Vorschau, Konflikte, Drag-and-drop.
6. **Bestätigen und Absagen:** Zu senden, Termin-Link, Warn-Modal, kostenpflichtige Absagen.
7. **Abschluss:** Playwright-Tests, Sicherheitsprüfung, Test auf echtem Android-Gerät und iPhone, Veröffentlichung nach meinem OK.

## 13. Abnahme

- [ ] Die Termine entsprechen der Tabelle in Abschnitt 6.
- [ ] Freitags endet kein Termin nach 17:30, samstags keiner nach 13:00.
- [ ] Ein Schüler kann keinen 4. Termin wählen, und der Import lehnt eine manipulierte Antwort mit 4 Terminen ab.
- [ ] Ohne Vor- und Nachname kann nichts gesendet werden.
- [ ] Der Wochen-Link enthält keine Schülernamen und keine Sperrgründe außer „Prüfung“.
- [ ] Kam die Absage genau 24:00 Stunden vorher an, ist sie kostenlos, bei 23:59 Stunden kostenpflichtig.
- [ ] Dieselbe Nachricht zweimal einfügen erzeugt keine Doppelten.
- [ ] Zwei feste Termine können sich nie überschneiden.
- [ ] HTML oder Skript im Namen wird nur als Text angezeigt.
- [ ] Ein automatischer Test bestätigt: keine Netzwerkanfragen außer an die eigenen Dateien.
- [ ] Nach dem Einspielen des Backups ist alles wieder da.
- [ ] Die App funktioniert offline (planen und sortieren).

## 14. Noch zu klären (vor Phase 2 nachfragen)

1. Wann ist Montag bis Donnerstag Feierabend? Bis zur Antwort: 18:00.
2. Bleibt eine späte Absage kostenpflichtig, wenn ein anderer Schüler den Termin übernimmt? Bis zur Antwort: ja, der Fahrlehrer kann sie manuell aufheben.

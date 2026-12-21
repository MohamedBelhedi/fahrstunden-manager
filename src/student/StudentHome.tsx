import { useEffect, useState } from 'react';
import { formatDate, isWeekOver } from '../domain/time';
import { LegalFooter } from '../legal/LegalFooter';
import { decodeAppointments } from '../links/appointmentsLink';
import { decodeWeek } from '../links/weekLink';
import { Page } from '../Page';
import { loadStudentLink, saveRole } from '../start/startMemory';
import { useNow } from '../ui/useNow';

/** Start page for students without a link. Offers the links they opened last in this browser. */
export function StudentHome() {
  const now = useNow();
  const [{ week, appointments }] = useState(() => ({
    week: loadStudentLink('week'),
    appointments: loadStudentLink('appointments'),
  }));
  useEffect(() => saveRole('student'), []);

  const offer = week === null ? null : decodeWeek(week);
  const openWeek = offer?.ok && !isWeekOver(offer.value.weekId, now) ? offer.value.weekId : null;
  const hasAppointments = appointments !== null && decodeAppointments(appointments).ok;

  return (
    <>
      <Page title="Deine Fahrstunden">
        {(openWeek || hasAppointments) && (
          <ul className="menu">
            {openWeek && <li><a href={`#w=${week}`}>Wunschtermine wählen, Woche ab {formatDate(openWeek)}</a></li>}
            {hasAppointments && <li><a href={`#t=${appointments}`}>Deine festen Termine</a></li>}
          </ul>
        )}
        <div className="card">
          <h2>So bekommst du einen Termin</h2>
          <ol>
            <li>Öffne den Link, den dir dein Fahrlehrer geschickt hat.</li>
            <li>Wähle deine Wunschtermine und schick ihm die fertige Nachricht.</li>
            <li>Warte auf seine Bestätigung. Erst dann ist ein Termin fest.</li>
          </ol>
          <p>
            {openWeek || hasAppointments
              ? 'Hier stehen nur Links, die du in diesem Browser geöffnet hast. Es gilt immer die neueste Nachricht deines Fahrlehrers.'
              : 'Du hast keinen Link? Frag deinen Fahrlehrer danach.'}
          </p>
        </div>
        <p><a href="#/start">Ansicht wechseln</a></p>
      </Page>
      <LegalFooter />
    </>
  );
}

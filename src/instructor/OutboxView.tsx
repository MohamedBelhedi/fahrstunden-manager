import { useState } from 'react';
import { studentName } from '../data/planning';
import type { AppData, OutboxMessage } from '../data/schema';
import { discardMessage, markSent } from '../data/sending';
import { addDays, formatDate, formatTime, instantToBerlin, mondayOf } from '../domain/time';
import { TEMPLATES } from '../messages/templates';
import { ShareButtons } from '../ui/ShareButtons';
import { useAction } from '../ui/useAction';
import { useNow } from '../ui/useNow';
import { messageText } from './outboxText';
import { PrepareAnswers } from './PrepareAnswers';
import { UndoBar } from './UndoBar';

const MAX_SENT_SHOWN = 30;

export function OutboxView({ data }: { data: AppData }) {
  const now = useNow();
  const { busy, error, run } = useAction();
  const open = data.outbox.filter((m) => m.sentAt === null).sort((a, b) => a.createdAt - b.createdAt);
  const sent = data.outbox.filter((m) => m.sentAt !== null).sort((a, b) => b.sentAt! - a.sentAt!).slice(0, MAX_SENT_SHOWN);

  const thisWeek = mondayOf(instantToBerlin(now).date);
  const weeks = [...new Set([
    ...data.appointments.filter((a) => a.status === 'confirmed').map((a) => mondayOf(a.date)),
    ...data.requests.filter((r) => r.status === 'open').map((r) => r.weekId),
  ])].filter((weekId) => weekId >= thisWeek && weekId <= addDays(thisWeek, 7 * 52)).sort();
  const isForEveryone = open.some((m) => m.studentId === null);

  return (
    <>
      {weeks.map((weekId) => <PrepareAnswers key={weekId} data={data} weekId={weekId} now={now} />)}
      {open.length === 0 && <p className="card">Zurzeit liegt keine Nachricht zum Senden bereit.</p>}
      {open.length > 0 && (
        <p className="muted">Die App kann nicht prüfen, ob eine Nachricht wirklich gesendet wurde. Hake sie deshalb danach selbst ab.</p>
      )}
      {isForEveryone && (
        <p className="muted">
          Tipp: Nutze für Nachrichten an alle eine WhatsApp-Broadcast-Liste statt einer Gruppe. So sehen Schüler die Nummern
          der anderen nicht.
        </p>
      )}
      <ul className="people">
        {open.map((message) => (
          <OpenMessage
            key={message.id} data={data} message={message} now={now} busy={busy}
            onSent={(text) => run(() => markSent(message.id, text))}
            onDiscard={() => run(() => discardMessage(message.id))}
          />
        ))}
      </ul>
      {sent.length > 0 && (
        <details>
          <summary>Abgehakt ({sent.length})</summary>
          <ul className="people">
            {sent.map((message) => (
              <li key={message.id} className="card">
                <h2>{recipient(data, message)}</h2>
                <p className="muted">{TEMPLATES[message.type].label} · {timeLabel(message.sentAt!)}</p>
                <p>{message.text}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <UndoBar error={error} />
    </>
  );
}

const recipient = (data: AppData, { studentId }: OutboxMessage) => (studentId ? studentName(data, studentId) : 'An alle');

export function timeLabel(instant: number): string {
  const { date, minutes } = instantToBerlin(instant);
  return `${formatDate(date)}, ${formatTime(minutes)}`;
}

interface OpenMessageProps {
  data: AppData;
  message: OutboxMessage;
  now: number;
  busy: boolean;
  onSent: (text: string) => void;
  onDiscard: () => void;
}

function OpenMessage({ data, message, now, busy, onSent, onDiscard }: OpenMessageProps) {
  /** The text that was handed to the messenger. The plan may change before it is checked off. */
  const [sharedText, setSharedText] = useState<string | null>(null);
  const text = messageText(data, message, now);
  const name = recipient(data, message);
  const phone = data.students.find(({ id }) => id === message.studentId)?.phone ?? '';
  const hasChanged = sharedText !== null && text !== null && sharedText !== text;
  return (
    <li className="card" aria-label={`${TEMPLATES[message.type].label}: ${name}`}>
      <h2>{name}</h2>
      <p className="muted">{TEMPLATES[message.type].label}</p>
      {text === null ? (
        <p>Diese Nachricht hat sich erledigt, zum Beispiel weil der Termin wieder vergeben oder vorbei ist.</p>
      ) : (
        <>
          <p className="message">{text}</p>
          <ShareButtons text={text} phone={phone} onShared={() => setSharedText(text)} />
          {hasChanged && (
            <p className="warning" role="alert">Der Plan hat sich seit dem Teilen geändert. Schicke die neue Fassung.</p>
          )}
        </>
      )}
      <div className="choices">
        {text !== null && (
          <button
            type="button" className={sharedText !== null && !hasChanged ? 'primary' : undefined} disabled={busy || hasChanged}
            aria-label={`Nachricht an ${name} gesendet, abhaken`} onClick={() => onSent(text)}
          >
            ✓ Gesendet, abhaken
          </button>
        )}
        {/* A change would come back at once, because the student still knows the old time. */}
        {(message.type !== 'changed' || text === null) && (
          <button type="button" disabled={busy} aria-label={`Nachricht an ${name} entfernen`} onClick={onDiscard}>Entfernen</button>
        )}
      </div>
    </li>
  );
}

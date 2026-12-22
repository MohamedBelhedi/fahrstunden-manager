import { useMemo, useState } from 'react';
import {
  classifyArrival, importReplies, matchStudents, openRequestsOf, studentName, wishStatus, type CancellationImport, type RequestImport,
} from '../data/planning';
import type { AppData, StoredAppointment, StoredRequest } from '../data/schema';
import { nameKey } from '../domain/person';
import {
  berlinToInstant, formatDate, formatTime, instantToBerlin, isLocalDate, isWeekOver, MINUTE_MS, mondayOf, parseTime,
  weekNumber,
  type LocalDate,
} from '../domain/time';
import type { Cancellation } from '../links/cancellationLink';
import { MAX_PASTE_LENGTH, parseReplies, type Reply } from '../links/replies';
import { encodeRequest, type SlotRequest } from '../links/requestLink';
import { slotKey } from '../links/slots';
import { Dialog, ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';
import { wishLabel, WishNote } from './RequestList';

const NEW_STUDENT = 'new';

interface Choice {
  /** Student id, NEW_STUDENT, or '' while undecided. */
  student?: string;
  /** Undefined follows the default, which is "no" when open wishes would be replaced. */
  isIncluded?: boolean | undefined;
}

interface Entry {
  request: SlotRequest;
  state: 'known' | 'over' | 'ready';
  student: string;
  /** Open wishes that would be replaced. */
  previous: StoredRequest[];
  isIncluded: boolean;
  /** A later message in the same text comes from the same student. */
  isOutdated: boolean;
}

interface CancellationChoice {
  date?: string;
  time?: string;
  isIncluded?: boolean;
}

interface CancellationEntry {
  cancellation: Cancellation;
  appointment: StoredAppointment | undefined;
  /** null until date and time are complete. */
  arrivedAt: number | null;
  result: ReturnType<typeof classifyArrival> | 'inFuture' | null;
  isIncluded: boolean;
}

interface PasteDialogProps {
  data: AppData;
  now: number;
  initialText?: string;
  onImported: (weekId: LocalDate) => void;
  onClose: () => void;
}

export function PasteDialog({ data, now, initialText = '', onImported, onClose }: PasteDialogProps) {
  const [text, setText] = useState(initialText);
  const [choices, setChoices] = useState<Readonly<Record<string, Choice>>>({});
  const [canPaste, setCanPaste] = useState(true);
  const { busy, error, run } = useAction();

  const replies = useMemo(() => parseReplies(text), [text]);
  const entries = useMemo(() => buildEntries(data, replies, choices, now), [data, replies, choices, now]);
  const [arrivals, setArrivals] = useState<Readonly<Record<string, CancellationChoice>>>({});
  const cancellations = buildCancellations(data, replies, arrivals, now);
  const cancelled = cancellations.filter((entry) => entry.isIncluded);
  const withoutTime = cancelled.filter(({ result }) => result !== 'free' && result !== 'chargeable').length;
  const included = entries.filter((entry) => entry.isIncluded);
  const count = included.length + cancelled.length;
  const undecided = included.filter((entry) => entry.student === '').length;
  // Shows competing wishes inside the pasted text as well.
  const preview = useMemo(() => withPastedWishes(data, entries), [data, entries]);

  const choose = (id: string, change: Choice) => setChoices({ ...choices, [id]: { ...choices[id], ...change } });

  async function paste() {
    try {
      setText((await navigator.clipboard.readText()).slice(0, MAX_PASTE_LENGTH));
    } catch {
      setCanPaste(false);
    }
  }

  function save() {
    const items = included.map(({ request, student, previous }): RequestImport => ({
      request, studentId: student === NEW_STUDENT ? null : student, replaceConfirmed: previous.length > 0,
    }));
    const cancels = cancelled.flatMap(({ cancellation: { studentId, appointmentId }, arrivedAt }): CancellationImport[] =>
      arrivedAt === null ? [] : [{ studentId, appointmentId, arrivedAt }]);
    const weekId = items[0]?.request.weekId ?? (cancelled[0]?.appointment && mondayOf(cancelled[0].appointment.date));
    if (!weekId || undecided > 0 || withoutTime > 0) return;
    run(async () => {
      await importReplies(items, cancels);
      onImported(weekId);
    });
  }

  return (
    <Dialog title="Nachricht einfügen" onClose={onClose}>
      <p>Kopiere eine oder mehrere Nachrichten deiner Schüler vollständig, also mit dem Link.</p>
      {canPaste ? (
        <button type="button" className="primary" onClick={() => void paste()}>Aus Zwischenablage einfügen</button>
      ) : (
        <p role="status">Die App darf die Zwischenablage nicht lesen. Tippe lange in das Feld und wähle „Einfügen“.</p>
      )}
      <label className="field">
        Nachrichten
        <textarea
          rows={4} maxLength={MAX_PASTE_LENGTH} value={text} autoComplete="off" spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      {text.trim() !== '' && replies.length === 0 && (
        <ErrorText text="Darin ist keine Antwort. Kopiere die ganze Nachricht, der Link am Ende gehört dazu." />
      )}
      {replies.map((reply, index) =>
        reply.kind === 'request' || reply.kind === 'cancellation' ? null : (
          <p key={index} className="warning">{replyProblem(reply)}</p>
        ),
      )}
      {entries.length + cancellations.length > 0 && (
        <>
          <h3>Vorschau</h3>
          <p>
            <strong>Prüfe bei jeder Antwort, ob der Name zum Absender im Messenger passt.</strong> Links lassen sich fälschen.
          </p>
        </>
      )}
      {replies.length === 1 && entries[0]?.state === 'ready' && (
        <a className="button" href={`#/eintragen=${encodeRequest(entries[0].request)}`}>Uhrzeit wählen und bestätigen</a>
      )}
      {entries.map((entry) => (
        <EntryPreview
          key={entry.request.id} data={data} preview={preview} entry={entry} now={now}
          onChoose={(change) => choose(entry.request.id, change)}
        />
      ))}

      {cancellations.map((entry) => (
        <CancellationPreview
          key={entry.cancellation.appointmentId} data={data} entry={entry} now={now}
          choice={arrivals[entry.cancellation.appointmentId] ?? {}}
          onChoose={(change) => {
            const { appointmentId } = entry.cancellation;
            setArrivals({ ...arrivals, [appointmentId]: { ...arrivals[appointmentId], ...change } });
          }}
        />
      ))}

      {withoutTime > 0 && <p role="status">Trage bei jeder Absage ein, wann die Nachricht ankam.</p>}
      {undecided > 0 && (
        <p role="status">
          {undecided === 1 ? '1 Antwort braucht' : `${undecided} Antworten brauchen`} noch eine Zuordnung zu einem Schüler.
        </p>
      )}
      <ErrorText text={error} />
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button type="button" className="primary" disabled={count === 0 || undecided > 0 || withoutTime > 0 || busy} onClick={save}>
          {count === 1 ? '1 Nachricht übernehmen' : `${count} Nachrichten übernehmen`}
        </button>
      </div>
    </Dialog>
  );
}

function replyProblem(reply: Extract<Reply, { kind: 'other' | 'broken' }>): string {
  switch (reply.kind) {
    case 'other':
      return 'Ein Link ist keine Antwort eines Schülers, zum Beispiel dein eigener Wochen-Link. Er wird übersprungen.';
    case 'broken':
      return reply.reason === 'unknownVersion'
        ? 'Eine Antwort stammt aus einer anderen Version der App und lässt sich nicht lesen. Lade die App neu.'
        : 'Eine Antwort ist beschädigt oder unvollständig und wird nicht übernommen. Kopiere sie noch einmal ganz.';
  }
}

function buildEntries(
  data: AppData, replies: readonly Reply[], choices: Readonly<Record<string, Choice>>, now: number,
): Entry[] {
  const entries = replies.flatMap((reply): Entry[] => {
    if (reply.kind !== 'request') return [];
    const { request } = reply;
    const choice = choices[request.id];
    const isKnown = data.requests.some((known) => known.id === request.id);
    const state = isKnown ? 'known' : isWeekOver(request.weekId, now) ? 'over' : 'ready';
    const matches = matchStudents(data, request);
    const student = choice?.student ?? (matches.length === 1 ? matches[0]!.id : '');
    const previous = openRequestsOf(data, student, request.weekId);
    return [{
      request, state, student, previous, isOutdated: false,
      // Replacing existing wishes needs an explicit yes.
      isIncluded: state === 'ready' && (choice?.isIncluded ?? previous.length === 0),
    }];
  });
  const person = ({ request, student }: Entry) =>
    `${request.weekId} ${student === NEW_STUDENT || student === '' ? nameKey(request.firstName, request.lastName) : student}`;
  return entries.map((entry, index) => ({
    ...entry,
    isOutdated: entry.isIncluded && entries.some((later, at) => at > index && later.isIncluded && person(later) === person(entry)),
  }));
}

/** Placeholder id for a student who is not stored yet. Matches how the import groups new students. */
const previewStudentId = ({ request, student }: Entry) =>
  student === NEW_STUDENT || student === '' ? `new:${nameKey(request.firstName, request.lastName)}` : student;

function withPastedWishes(data: AppData, entries: readonly Entry[]): AppData {
  const active = entries.filter((entry) => entry.isIncluded && !entry.isOutdated);
  const replaced = new Set(active.flatMap((entry) => entry.previous.map((request) => request.id)));
  const students = active
    .filter((entry) => !data.students.some((student) => student.id === entry.student))
    .map((entry) => ({
      id: previewStudentId(entry), firstName: entry.request.firstName, lastName: entry.request.lastName,
      phone: '', note: '', active: true,
    }));
  return {
    ...data,
    students: [...data.students, ...students],
    requests: [
      ...data.requests.filter((request) => !replaced.has(request.id)),
      ...active.map((entry): StoredRequest => ({
        id: entry.request.id, weekId: entry.request.weekId, slots: entry.request.slots,
        studentId: previewStudentId(entry), receivedAt: 0, status: 'open',
      })),
    ],
  };
}

interface EntryPreviewProps {
  data: AppData;
  preview: AppData;
  entry: Entry;
  now: number;
  onChoose: (change: Choice) => void;
}

function EntryPreview({ data, preview, entry, now, onChoose }: EntryPreviewProps) {
  const { request, state, student, previous, isIncluded, isOutdated } = entry;
  const name = `${request.firstName} ${request.lastName}`;
  const matches = matchStudents(data, request);
  const sorted = [...data.students].sort((a, b) => a.lastName.localeCompare(b.lastName, 'de'));
  return (
    <section className="preview entry" aria-label={`Antwort von ${name}`}>
      <strong>{name}</strong>
      <p className="muted">KW {weekNumber(request.weekId)}, Woche ab {formatDate(request.weekId)}</p>
      <ul className="wishes">
        {request.slots.map((slot) => (
          <li key={slotKey(slot)}>
            <span>
              {wishLabel(slot)}
              {state === 'ready' && <WishNote data={preview} status={wishStatus(preview, previewStudentId(entry), slot, now)} />}
            </span>
          </li>
        ))}
      </ul>
      {state === 'known' && <p><strong>Schon übernommen.</strong> Diese Antwort wird nicht noch einmal gespeichert.</p>}
      {state === 'over' && <p><strong>Diese Woche ist vorbei.</strong> Die Antwort wird nicht übernommen.</p>}
      {state === 'ready' && (
        <>
          <label className="field">
            {matches.length === 1 ? 'Schüler' : matches.length === 0 ? 'Unbekannter Name. Wer ist das?' : 'Name mehrfach vorhanden. Wer ist das?'}
            <select value={student} onChange={(event) => onChoose({ student: event.target.value, isIncluded: undefined })}>
              <option value="">Bitte wählen</option>
              <option value={NEW_STUDENT}>Neu anlegen: {name}</option>
              {sorted.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.firstName} {option.lastName}{option.active ? '' : ' (inaktiv)'}{option.phone && `, ${option.phone}`}
                </option>
              ))}
            </select>
          </label>
          {previous.length > 0 && (
            <p className="warning">
              <strong>Es gibt schon offene Wünsche:</strong>{' '}
              {previous.flatMap((old) => old.slots).map(wishLabel).join('; ')}. Feste Termine bleiben in jedem Fall.
            </p>
          )}
          {isOutdated && <p className="contested">⚠ Weiter unten steht eine neuere Antwort dieses Schülers. Nur die neuere bleibt offen.</p>}
          <label className="choice wide">
            <input type="checkbox" checked={isIncluded} onChange={(event) => onChoose({ isIncluded: event.target.checked })} />
            {previous.length > 0 ? 'Offene Wünsche durch diese ersetzen' : 'Übernehmen'}
          </label>
        </>
      )}
    </section>
  );
}

function buildCancellations(
  data: AppData, replies: readonly Reply[], arrivals: Readonly<Record<string, CancellationChoice>>, now: number,
): CancellationEntry[] {
  return replies.flatMap((reply): CancellationEntry[] => {
    if (reply.kind !== 'cancellation') return [];
    const { cancellation } = reply;
    const choice = arrivals[cancellation.appointmentId] ?? {};
    const appointment = data.appointments.find(
      (a) => a.id === cancellation.appointmentId && a.studentId === cancellation.studentId,
    );
    const time = parseTime(choice.time ?? '');
    const arrivedAt = time !== null && isLocalDate(choice.date ?? '') ? berlinToInstant(choice.date!, time) : null;
    const isOpen = appointment?.status === 'confirmed';
    const result = !isOpen || arrivedAt === null ? null : arrivedAt > now + MINUTE_MS ? 'inFuture' : classifyArrival(appointment, arrivedAt);
    return [{ cancellation, appointment, arrivedAt, result, isIncluded: isOpen && result !== 'tooLate' && (choice.isIncluded ?? true) }];
  });
}

interface CancellationPreviewProps {
  data: AppData;
  entry: CancellationEntry;
  choice: CancellationChoice;
  now: number;
  onChoose: (change: CancellationChoice) => void;
}

function CancellationPreview({ data, entry: { appointment, result, isIncluded }, choice, now, onChoose }: CancellationPreviewProps) {
  if (!appointment) {
    return <p className="warning">Eine Absage passt zu keinem Termin in dieser App. Sie wird nicht übernommen.</p>;
  }
  const name = studentName(data, appointment.studentId);
  return (
    <section className="preview entry" aria-label={`Absage von ${name}`}>
      <strong>Absage: {name}</strong>
      <p>{wishLabel(appointment)}</p>
      {appointment.status !== 'confirmed' ? (
        <p><strong>Schon abgesagt.</strong> Diese Nachricht ändert nichts mehr.</p>
      ) : (
        <>
          <fieldset>
            <legend>Wann kam die Nachricht an?</legend>
            <div className="row">
              <label className="field">
                Datum
                <input type="date" value={choice.date ?? ''} onChange={(event) => onChoose({ date: event.target.value })} />
              </label>
              <label className="field">
                Uhrzeit
                <input type="time" value={choice.time ?? ''} onChange={(event) => onChoose({ time: event.target.value })} />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                const { date, minutes } = instantToBerlin(now);
                onChoose({ date, time: formatTime(minutes) });
              }}
            >
              Gerade eben
            </button>
          </fieldset>
          <p role="status">
            {result === 'free' && <strong>✓ Kostenlos: rechtzeitig angekommen oder von dir verschoben.</strong>}
            {result === 'chargeable' && <strong className="contested">⚠ Kostenpflichtig: weniger als 24 Stunden vor Beginn.</strong>}
            {result === 'tooLate' && <strong className="contested">✕ Nach Terminbeginn angekommen. Die Absage ist nicht mehr möglich.</strong>}
            {result === 'inFuture' && <strong className="contested">✕ Dieser Zeitpunkt liegt in der Zukunft.</strong>}
          </p>
          {result !== 'tooLate' && (
            <label className="choice wide">
              <input type="checkbox" checked={isIncluded} onChange={(event) => onChoose({ isIncluded: event.target.checked })} />
              Absage übernehmen
            </label>
          )}
          <p className="muted">Danach ist der Termin frei. Unter „Zu senden“ liegt dann eine Nachricht an alle, wenn er noch bevorsteht.</p>
        </>
      )}
    </section>
  );
}

import { useState } from 'react';
import { confirmedInWeek } from '../data/outbox';
import { studentName } from '../data/planning';
import type { AppData } from '../data/schema';
import { pendingAnswers, prepareAnswers, type PendingAnswer } from '../data/sending';
import { berlinToInstant, weekNumber, type LocalDate } from '../domain/time';
import { Dialog, ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';
import { wishLabel } from './RequestList';

const keyOf = ({ studentId, type }: PendingAnswer) => `${type}-${studentId}`;

interface PrepareAnswersProps {
  data: AppData;
  weekId: LocalDate;
  now: number;
  isSecondary?: boolean;
}

/** Button with preview. Nothing is prepared before the instructor confirms the list. */
export function PrepareAnswers({ data, weekId, now, isSecondary = false }: PrepareAnswersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pending = pendingAnswers(data, weekId, now);
  if (pending.length === 0 && !isOpen) return null;
  return (
    <>
      <button type="button" className={isSecondary ? undefined : 'primary paste'} onClick={() => setIsOpen(true)}>
        Antworten vorbereiten, KW {weekNumber(weekId)} ({pending.length})
      </button>
      {isOpen && <PrepareDialog data={data} weekId={weekId} now={now} pending={pending} onClose={() => setIsOpen(false)} />}
    </>
  );
}

interface PrepareDialogProps {
  data: AppData;
  weekId: LocalDate;
  now: number;
  pending: PendingAnswer[];
  onClose: () => void;
}

function PrepareDialog({ data, weekId, now, pending, onClose }: PrepareDialogProps) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  const { busy, error, run } = useAction();
  // Nobody should be turned down while a wish could still be granted.
  const isChosen = (answer: PendingAnswer) => choices[keyOf(answer)] ?? (answer.type === 'confirmation' || !answer.hasPossibleWish);
  const chosen = pending.filter(isChosen);

  return (
    <Dialog title={`Antworten für KW ${weekNumber(weekId)}`} onClose={onClose}>
      <p>Die Nachrichten liegen danach unter „Zu senden“. Offene Wünsche dieser Schüler gelten dann als erledigt.</p>
      {pending.map((answer) => {
        const slots = confirmedInWeek(data, answer.studentId, weekId).filter((a) => berlinToInstant(a.date, a.start) > now);
        return (
          <label key={keyOf(answer)} className="choice wide answer">
            <input
              type="checkbox" checked={isChosen(answer)}
              onChange={(event) => setChoices({ ...choices, [keyOf(answer)]: event.target.checked })}
            />
            <span>
              <strong>{studentName(data, answer.studentId)}</strong>
              <small>{answer.type === 'confirmation' ? `Bestätigung: ${slots.map(wishLabel).join('; ')}` : 'Kein Termin möglich'}</small>
              {answer.hasPossibleWish && <small className="contested">⚠ Ein offener Wunsch wäre noch möglich</small>}
            </span>
          </label>
        );
      })}
      <ErrorText text={error} />
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button
          type="button" className="primary" disabled={chosen.length === 0 || busy}
          onClick={() => run(async () => { await prepareAnswers(weekId, chosen); onClose(); })}
        >
          {chosen.length === 1 ? '1 Nachricht vorbereiten' : `${chosen.length} Nachrichten vorbereiten`}
        </button>
      </div>
    </Dialog>
  );
}

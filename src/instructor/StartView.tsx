import { useState, type ReactNode } from 'react';
import { studentName } from '../data/planning';
import type { AppData } from '../data/schema';
import { formatDate, upcomingWeek, weekNumber } from '../domain/time';
import { isAppleMobile } from '../start/device';
import { useNow } from '../ui/useNow';
import { nextStep, offerChanges, openTasks, type NextStep, type Task } from './nextSteps';
import { Notices } from './Notices';
import { OutdatedLink } from './OutdatedLink';
import { PasteDialog } from './PasteDialog';
import { PrepareAnswers } from './PrepareAnswers';
import { ShareWeekDialog } from './ShareWeekDialog';
import { UndoBar } from './UndoBar';
import { buildWeekOffer } from './weekOffer';

const MAX_NAMES = 3;

/** Shows one big button for the next step. Everything else stays small below it. */
export function StartView({ data }: { data: AppData }) {
  const now = useNow();
  const [dialog, setDialog] = useState<'share' | 'paste' | null>(null);
  const step = nextStep(data, now);
  const otherTasks = openTasks(data, now).slice(1);
  const weekId = upcomingWeek(now);
  // The notice about an outdated link already offers this.
  const canShare = step.kind !== 'share' && !offerChanges(data, weekId, now) && buildWeekOffer(data, weekId, now).freeSlots.length > 0;
  const wasShared = data.settings.sharedWeeks?.includes(weekId) ?? false;
  const share = () => setDialog('share');
  const paste = () => setDialog('paste');

  return (
    <>
      <section className="card next-step" aria-label="Nächster Schritt">
        <NextStepCard data={data} step={step} now={now} onShare={share} onPaste={paste} />
      </section>

      <OutdatedLink data={data} weekId={weekId} now={now} onShare={share} />

      {(otherTasks.length > 0 || canShare || step.kind !== 'wait') && (
        <section aria-label="Außerdem möglich">
          <h2>Außerdem möglich</h2>
          <div className="more-steps">
            {otherTasks.map((task) =>
              task.kind === 'prepare'
                ? <PrepareAnswers key={`prepare-${task.weekId}`} data={data} weekId={task.weekId} now={now} isSecondary />
                : <a key={task.kind === 'decide' ? task.weekId : task.kind} className="button secondary" href={hrefOf(task)}>{labelOf(task)}</a>,
            )}
            {step.kind !== 'wait' && <button type="button" onClick={paste}>Antwort aus WhatsApp einfügen</button>}
            {canShare && (
              <button type="button" onClick={share}>{wasShared ? 'Freie Zeiten noch einmal verschicken' : 'Freie Zeiten verschicken'}</button>
            )}
          </div>
        </section>
      )}

      <Notices data={data} now={now} />
      <UndoBar />

      {dialog === 'share' && <ShareWeekDialog data={data} weekId={weekId} isUpcoming now={now} onClose={() => setDialog(null)} />}
      {dialog === 'paste' && (
        <PasteDialog data={data} now={now} onClose={() => setDialog(null)} onImported={() => setDialog(null)} />
      )}
    </>
  );
}

const hrefOf = (task: Task) => (task.kind === 'send' ? '#/senden' : '#/wuensche');

function labelOf(task: Task): string {
  switch (task.kind) {
    case 'send': {
      const [one, many] = task.onlyConfirmations ? ['Bestätigung', 'Bestätigungen'] : ['Nachricht', 'Nachrichten'];
      return `${task.count} ${task.count === 1 ? one : many} abschicken`;
    }
    case 'decide':
      return `Wünsche für KW ${weekNumber(task.weekId)} verteilen (${task.studentIds.length})`;
    case 'prepare':
      return `Antworten vorbereiten, KW ${weekNumber(task.weekId)} (${task.count})`;
  }
}

interface NextStepCardProps {
  data: AppData;
  step: NextStep;
  now: number;
  onShare: () => void;
  onPaste: () => void;
}

function NextStepCard({ data, step, now, onShare, onPaste }: NextStepCardProps) {
  switch (step.kind) {
    case 'send':
      return (
        <Step title={labelOf(step)} text="Schicke sie per WhatsApp ab und hake sie danach ab. Erst dann weiß der Schüler Bescheid.">
          <a className="button" href={hrefOf(step)}>Zum Abschicken</a>
        </Step>
      );
    case 'decide': {
      const names = step.studentIds.slice(0, MAX_NAMES).map((id) => studentName(data, id)).join(', ');
      const rest = step.studentIds.length - MAX_NAMES;
      const count = step.studentIds.length;
      return (
        <Step
          title={count === 1 ? '1 Schüler wartet auf einen Termin' : `${count} Schüler warten auf einen Termin`}
          text={`${names}${rest > 0 ? ` und ${rest} weitere` : ''}, Woche ab ${formatDate(step.weekId)}. Tippe beim passenden Wunsch auf „Eintragen“.`}
        >
          <a className="button" href={hrefOf(step)}>Wünsche ansehen</a>
        </Step>
      );
    }
    case 'prepare':
      return (
        <Step title="Gib deinen Schülern Bescheid" text="Die App schreibt die Nachrichten für dich. Du prüfst sie und schickst sie danach ab.">
          <PrepareAnswers data={data} weekId={step.weekId} now={now} />
        </Step>
      );
    case 'share':
      return (
        <Step
          title="Schicke deine freien Zeiten"
          text={`Für die Woche ab ${formatDate(step.weekId)}. Deine Schüler tippen auf den Link und wählen ihre Wunschtermine.`}
        >
          <button type="button" className="primary" onClick={onShare}>Freie Zeiten verschicken</button>
          <p><a href="#/woche">Vorher Pausen, Prüfungen und freie Tage prüfen</a></p>
        </Step>
      );
    case 'wait':
      return (
        <Step
          title={step.reason === 'shared' ? 'Warte auf Antworten' : 'Kommende Woche ist nichts mehr frei'}
          text={isAppleMobile()
            ? 'Kommt eine Antwort in WhatsApp an? Kopiere die ganze Nachricht und füge sie hier ein. Von allein kommt sie nicht in die App.'
            : 'Kommt eine Antwort in WhatsApp an? Tippe dort auf den Link, dann kannst du den Termin gleich eintragen. Öffnet er sich in einem anderen Browser, kopiere die Nachricht und füge sie hier ein.'}
        >
          <button type="button" className="primary" onClick={onPaste}>Antwort aus WhatsApp einfügen</button>
        </Step>
      );
  }
}

function Step({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <>
      <p className="muted">Dein nächster Schritt</p>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </>
  );
}

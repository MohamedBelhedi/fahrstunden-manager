import { useState } from 'react';
import type { AppData } from '../data/schema';
import { isWeekOver, upcomingWeek, weekNumber, type LocalDate } from '../domain/time';
import { useNow } from '../ui/useNow';
import { openTasks } from './nextSteps';
import { PasteDialog } from './PasteDialog';
import { PrepareAnswers } from './PrepareAnswers';
import { WeekBoard } from './WeekBoard';
import { WeekNav } from './WeekNav';

export function RequestsView({ data }: { data: AppData }) {
  const now = useNow();
  const tasks = openTasks(data, now);
  // Opens where wishes are waiting, which may be a later week than the upcoming one.
  const [chosenWeek, setChosenWeek] = useState<LocalDate | null>(() => tasks.find((task) => task.kind === 'decide')?.weekId ?? null);
  const [isPasting, setIsPasting] = useState(false);
  const monday = chosenWeek ?? upcomingWeek(now);

  const openWeeks = data.requests.filter((r) => r.status === 'open' && !isWeekOver(r.weekId, now)).map((r) => r.weekId);
  const otherWeeks = [...new Set(openWeeks)].filter((weekId) => weekId !== monday).sort();

  return (
    <>
      <button type="button" className="primary paste" onClick={() => setIsPasting(true)}>Nachricht einfügen</button>
      {tasks[0]?.kind === 'send' && !tasks.some((task) => task.kind === 'decide') && (
        <a className="button paste-next" href="#/senden">Weiter zum Abschicken ({tasks[0].count})</a>
      )}
      <WeekNav monday={monday} now={now} onChange={setChosenWeek} />
      {otherWeeks.length > 0 && (
        <div className="choices">
          {otherWeeks.map((weekId) => (
            <button key={weekId} type="button" onClick={() => setChosenWeek(weekId)}>
              Offene Wünsche in KW {weekNumber(weekId)} ({openWeeks.filter((other) => other === weekId).length})
            </button>
          ))}
        </div>
      )}
      <PrepareAnswers data={data} weekId={monday} now={now} />
      <WeekBoard data={data} monday={monday} now={now} withRequests />
      {isPasting && (
        <PasteDialog
          data={data}
          now={now}
          onClose={() => setIsPasting(false)}
          onImported={(weekId) => {
            setChosenWeek(weekId);
            setIsPasting(false);
          }}
        />
      )}
    </>
  );
}

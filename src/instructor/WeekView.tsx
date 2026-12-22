import { useState } from 'react';
import type { AppData } from '../data/schema';
import { isWeekOver, upcomingWeek, type LocalDate } from '../domain/time';
import { useNow } from '../ui/useNow';
import { Notices } from './Notices';
import { OutdatedLink } from './OutdatedLink';
import { ShareWeekDialog } from './ShareWeekDialog';
import { WeekBoard } from './WeekBoard';
import { WeekNav } from './WeekNav';

export function WeekView({ data }: { data: AppData }) {
  const now = useNow();
  const upcoming = upcomingWeek(now);
  const [chosenWeek, setChosenWeek] = useState<LocalDate | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const monday = chosenWeek ?? upcoming;

  return (
    <>
      <Notices data={data} now={now} />
      <WeekNav monday={monday} now={now} onChange={setChosenWeek} />
      {!isWeekOver(monday, now) && (
        <button type="button" className="primary share-week" onClick={() => setIsSharing(true)}>Woche teilen</button>
      )}
      <OutdatedLink data={data} weekId={monday} now={now} onShare={() => setIsSharing(true)} />
      <WeekBoard data={data} monday={monday} now={now} />
      {isSharing && (
        <ShareWeekDialog data={data} weekId={monday} isUpcoming={monday === upcoming} now={now} onClose={() => setIsSharing(false)} />
      )}
    </>
  );
}

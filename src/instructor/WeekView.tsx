import { useState } from 'react';
import { isBackupDue } from '../data/backup';
import { updateSettings } from '../data/repository';
import type { AppData } from '../data/schema';
import { isWeekOver, upcomingWeek, type LocalDate } from '../domain/time';
import { useNow } from '../ui/useNow';
import { ShareWeekDialog } from './ShareWeekDialog';
import { WeekBoard } from './WeekBoard';
import { WeekNav } from './WeekNav';

const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false;

export function WeekView({ data }: { data: AppData }) {
  const now = useNow();
  const upcoming = upcomingWeek(now);
  const [chosenWeek, setChosenWeek] = useState<LocalDate | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const monday = chosenWeek ?? upcoming;

  return (
    <>
      {isBackupDue(data, now) && (
        <div className="notice">
          <p><strong>Backup fällig.</strong> Deine Daten liegen nur auf diesem Gerät. Das letzte Backup ist mindestens 7 Tage her oder fehlt.</p>
          <a className="button" href="#/einstellungen">Jetzt sichern</a>
        </div>
      )}
      {!data.settings.installHintDismissed && !isInstalled() && (
        <div className="notice">
          <p>
            <strong>Installiere die App, bevor du Daten einträgst.</strong> Auf dem iPhone hat die installierte App
            einen eigenen Speicher. iPhone: „Teilen“, dann „Zum Home-Bildschirm“. Android: Menü, dann „App installieren“.
          </p>
          <button type="button" onClick={() => void updateSettings({ installHintDismissed: true })}>Verstanden</button>
        </div>
      )}
      <WeekNav monday={monday} now={now} onChange={setChosenWeek} />
      {!isWeekOver(monday, now) && (
        <button type="button" className="primary share-week" onClick={() => setIsSharing(true)}>Woche teilen</button>
      )}
      <WeekBoard data={data} monday={monday} now={now} />
      {isSharing && (
        <ShareWeekDialog data={data} weekId={monday} isUpcoming={monday === upcoming} now={now} onClose={() => setIsSharing(false)} />
      )}
    </>
  );
}

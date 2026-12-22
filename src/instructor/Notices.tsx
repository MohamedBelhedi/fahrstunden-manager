import { isBackupDue } from '../data/backup';
import { updateSettings } from '../data/repository';
import type { AppData } from '../data/schema';

const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false;

export function Notices({ data, now }: { data: AppData; now: number }) {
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
    </>
  );
}

import { useEffect } from 'react';
import { removeOldData } from '../data/sending';
import { useAppData, type AppDataState } from '../data/useAppData';
import type { InstructorView } from '../routing/route';
import { Page } from '../Page';
import { saveRole } from '../start/startMemory';
import { NavIcon, type NavIconName } from './NavIcon';
import { ChargesView } from './ChargesView';
import { OutboxView } from './OutboxView';
import { RequestsView } from './RequestsView';
import { SettingsView } from './SettingsView';
import { StartView } from './StartView';
import { StudentsView } from './StudentsView';
import { WeekView } from './WeekView';

const TITLES: Record<InstructorView, string> = {
  uebersicht: 'Start',
  woche: 'Woche',
  wuensche: 'Wünsche',
  senden: 'Zu senden',
  schueler: 'Schüler',
  mehr: 'Mehr',
  absagen: 'Kostenpflichtige Absagen',
  einstellungen: 'Einstellungen und Backup',
};

const TABS: readonly NavIconName[] = ['uebersicht', 'woche', 'wuensche', 'senden', 'mehr'];

export function InstructorArea({ view }: { view: InstructorView }) {
  const state = useAppData();
  const openCount = state.status === 'ready' ? state.data.outbox.filter((message) => message.sentAt === null).length : 0;
  useEffect(() => {
    saveRole('instructor');
    // Asks the browser not to evict the data when storage runs low.
    void navigator.storage?.persist?.().catch(() => undefined);
    // A failure shows up in the view as well, and the next start tries again.
    void removeOldData().catch(() => undefined);
  }, []);

  return (
    <div className="with-nav">
      <Page title={TITLES[view]}>
        <Content view={view} state={state} />
      </Page>
      <nav className="tabs" aria-label="Hauptnavigation">
        {TABS.map((tab) => (
          <a key={tab} href={`#/${tab}`} aria-current={currentState(tab, view)}>
            <NavIcon name={tab} />
            <span>{TITLES[tab]}</span>
            {tab === 'senden' && openCount > 0 && <span className="badge">{openCount}<span className="hidden"> offen</span></span>}
          </a>
        ))}
      </nav>
    </div>
  );
}

function Content({ view, state }: { view: InstructorView; state: AppDataState }) {
  if (view === 'mehr') return <MoreMenu />;
  if (state.status === 'loading') return <p>Daten werden geladen …</p>;
  if (state.status === 'failed') {
    return (
      <p className="card" role="alert">
        Die Daten konnten nicht geladen werden. Schließe die App und öffne sie neu. Im privaten Modus des Browsers
        funktioniert die App nicht.
      </p>
    );
  }
  switch (view) {
    case 'uebersicht':
      return <StartView data={state.data} />;
    case 'woche':
      return <WeekView data={state.data} />;
    case 'wuensche':
      return <RequestsView data={state.data} />;
    case 'schueler':
      return <StudentsView data={state.data} />;
    case 'einstellungen':
      return <SettingsView data={state.data} />;
    case 'senden':
      return <OutboxView data={state.data} />;
    case 'absagen':
      return <ChargesView data={state.data} />;
  }
}

function currentState(tab: NavIconName, view: InstructorView): 'page' | 'true' | undefined {
  if (tab === view) return 'page';
  const isSubPage = view === 'schueler' || view === 'absagen' || view === 'einstellungen';
  return tab === 'mehr' && isSubPage ? 'true' : undefined;
}

function MoreMenu() {
  return (
    <ul className="menu">
      <li><a href="#/schueler">Schüler</a></li>
      <li><a href="#/absagen">Kostenpflichtige Absagen</a></li>
      <li><a href="#/einstellungen">Einstellungen und Backup</a></li>
      <li><a href="#/start">Ansicht wechseln</a></li>
      <li><a href="#/datenschutz">Datenschutz</a></li>
      <li><a href="#/impressum">Impressum</a></li>
    </ul>
  );
}

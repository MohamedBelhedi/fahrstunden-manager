import { Fragment, useEffect, useState } from 'react';
import { updateSettings, updateWorkSettings } from '../data/repository';
import type { AppData, Settings } from '../data/schema';
import { normalizePhone } from '../domain/person';
import { ALLOWED_DAY_STARTS, createDayPlan, validateDayPlan, type WorkSettings } from '../domain/schedule';
import { formatTime, parseTime } from '../domain/time';
import { fridayReminder } from '../messages/reminder';
import { downloadFile } from '../ui/download';
import { BackupSection } from './BackupSection';
import { MessageTexts, Retention } from './MessageSettings';
import { ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';

export function SettingsView({ data }: { data: AppData }) {
  // Restoring a backup replaces the settings, so the forms have to start over.
  const [restores, setRestores] = useState(0);
  return (
    <>
      <BackupSection data={data} onRestored={() => setRestores((count) => count + 1)} />
      <Fragment key={restores}>
        <WorkTimes settings={data.settings} />
        <Contact settings={data.settings} />
        <MessageTexts settings={data.settings} />
        <Retention settings={data.settings} />
      </Fragment>
      <Reminder />
      <StorageStatus />
    </>
  );
}

function WorkTimes({ settings }: { settings: Settings }) {
  const { work } = settings;
  const [form, setForm] = useState({
    dayStart: work.dayStart,
    breakStart: formatTime(work.break.start),
    breakEnd: formatTime(work.break.end),
    endMondayToThursday: formatTime(work.endMondayToThursday),
    endFriday: formatTime(work.endFriday),
    endSaturday: formatTime(work.endSaturday),
    lessonMinutes: String(work.lessonMinutes),
    maxPerWeek: settings.maxPerWeek,
  });
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const next = parseWork(form);

  function change(changes: Partial<typeof form>) {
    setSaved(false);
    setForm({ ...form, ...changes });
  }
  const timeField = (label: string, key: 'breakStart' | 'breakEnd' | 'endMondayToThursday' | 'endFriday' | 'endSaturday') => (
    <label className="field">
      {label}
      <input type="time" value={form[key]} onChange={(event) => change({ [key]: event.target.value })} />
    </label>
  );

  return (
    <section className="card" aria-label="Standardzeiten">
      <h2>Standardzeiten</h2>
      <p className="muted">Tage mit festen Terminen oder eigenen Zeiten ändern sich nicht.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!next) return;
          run(async () => {
            await updateWorkSettings(next);
            await updateSettings({ maxPerWeek: form.maxPerWeek });
            setSaved(true);
          });
        }}
      >
        <label className="field">
          Arbeitsbeginn
          <select value={form.dayStart} onChange={(event) => change({ dayStart: Number(event.target.value) })}>
            {ALLOWED_DAY_STARTS.map((start) => <option key={start} value={start}>{formatTime(start)}</option>)}
          </select>
        </label>
        {timeField('Pause von', 'breakStart')}
        {timeField('Pause bis', 'breakEnd')}
        {timeField('Ende Montag bis Donnerstag', 'endMondayToThursday')}
        {timeField('Ende Freitag (spätestens 17:30)', 'endFriday')}
        {timeField('Ende Samstag (spätestens 13:00)', 'endSaturday')}
        <label className="field">
          Terminlänge in Minuten
          <input type="number" inputMode="numeric" min={15} max={240} value={form.lessonMinutes} onChange={(event) => change({ lessonMinutes: event.target.value })} />
        </label>
        <label className="field">
          Termine pro Schüler und Woche
          <select value={form.maxPerWeek} onChange={(event) => change({ maxPerWeek: Number(event.target.value) })}>
            {[1, 2, 3].map((count) => <option key={count}>{count}</option>)}
          </select>
        </label>
        {!next && <ErrorText text="Prüfe die Zeiten: Die Pause muss in der Arbeitszeit liegen, Freitag endet spätestens um 17:30, Samstag um 13:00." />}
        <ErrorText text={error} />
        <button type="submit" className="primary" disabled={!next || busy}>Zeiten speichern</button>
        <p role="status">{saved && 'Gespeichert.'}</p>
      </form>
    </section>
  );
}

interface WorkForm {
  dayStart: number;
  breakStart: string;
  breakEnd: string;
  endMondayToThursday: string;
  endFriday: string;
  endSaturday: string;
  lessonMinutes: string;
}

function parseWork(form: WorkForm): WorkSettings | null {
  const breakStart = parseTime(form.breakStart);
  const breakEnd = parseTime(form.breakEnd);
  const endMondayToThursday = parseTime(form.endMondayToThursday);
  const endFriday = parseTime(form.endFriday);
  const endSaturday = parseTime(form.endSaturday);
  const lessonMinutes = Number(form.lessonMinutes);
  if (
    breakStart === null || breakEnd === null || endMondayToThursday === null || endFriday === null ||
    endSaturday === null || !Number.isInteger(lessonMinutes) || lessonMinutes < 15 || lessonMinutes > 240
  ) {
    return null;
  }
  const work: WorkSettings = {
    dayStart: form.dayStart, break: { start: breakStart, end: breakEnd },
    endMondayToThursday, endFriday, endSaturday, lessonMinutes,
  };
  // createDayPlan caps late ends silently, so put the entered value back before validating.
  const samples = [['2026-01-05', endMondayToThursday], ['2026-01-09', endFriday], ['2026-01-10', endSaturday]] as const;
  const isValid = samples.every(([date, end]) => {
    const plan = createDayPlan(date, work);
    return plan !== null && validateDayPlan({ ...plan, end }).length === 0;
  });
  return isValid ? work : null;
}

function Contact({ settings }: { settings: Settings }) {
  const [phone, setPhone] = useState(settings.phone);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const normalized = phone.trim() === '' ? '' : normalizePhone(phone);

  return (
    <section className="card" aria-label="Deine Telefonnummer">
      <h2>Deine Telefonnummer</h2>
      <p className="muted">Sie steht später in den Links, damit Schüler dir antworten können.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (normalized === null) return;
          run(async () => {
            await updateSettings({ phone: normalized });
            setPhone(normalized);
            setSaved(true);
          });
        }}
      >
        <label className="field">
          Telefonnummer
          <input type="tel" maxLength={30} autoComplete="tel" value={phone} onChange={(event) => { setSaved(false); setPhone(event.target.value); }} />
        </label>
        {normalized === null && <ErrorText text="Diese Telefonnummer ist nicht gültig. Beispiel: 0170 1234567" />}
        <ErrorText text={error} />
        <button type="submit" className="primary" disabled={normalized === null || busy}>Nummer speichern</button>
        <p role="status">{saved && 'Gespeichert.'}</p>
      </form>
    </section>
  );
}

function Reminder() {
  const [time, setTime] = useState('18:00');
  const minutes = parseTime(time);
  return (
    <section className="card" aria-label="Erinnerung am Freitag">
      <h2>Erinnerung am Freitag</h2>
      <p className="muted">
        Die App kann dich nicht selbst benachrichtigen. Lade die Erinnerung herunter und öffne sie in deinem Kalender.
      </p>
      <label className="field">
        Uhrzeit
        <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
      </label>
      <button
        type="button"
        disabled={minutes === null}
        onClick={() => {
          if (minutes === null) return;
          downloadFile(fridayReminder(minutes, Date.now()), 'fahrstunden-woche-teilen.ics', 'text/calendar;charset=utf-8');
        }}
      >
        Kalender-Erinnerung herunterladen
      </button>
    </section>
  );
}

function StorageStatus() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => undefined);
  }, []);
  if (persisted === null) return null;
  return (
    <section className="card" aria-label="Speicher">
      <h2>Speicher</h2>
      <p>
        {persisted
          ? 'Geschützt: Der Browser löscht deine Daten nicht von selbst.'
          : 'Nicht geschützt: Der Browser könnte deine Daten bei Platzmangel löschen. Installiere die App auf dem Home-Bildschirm und mache regelmäßig ein Backup.'}
      </p>
      {!persisted && (
        <button type="button" onClick={() => void navigator.storage.persist().then(setPersisted, () => undefined)}>
          Schutz anfragen
        </button>
      )}
    </section>
  );
}

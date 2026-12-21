import { useState } from 'react';
import {
  BackupError, decryptBackup, encryptBackup, MAX_BACKUP_BYTES, MIN_PASSWORD_LENGTH,
  type BackupContent, type BackupErrorReason,
} from '../data/backup';
import { replaceAll, updateSettings } from '../data/repository';
import type { AppData } from '../data/schema';
import { formatDate, formatTime, instantToBerlin } from '../domain/time';
import { ConfirmDialog, ErrorText } from '../ui/Dialog';
import { downloadFile } from '../ui/download';
import { useAction } from '../ui/useAction';

const IMPORT_ERRORS: Record<BackupErrorReason, string> = {
  notABackup: 'Das ist keine Backup-Datei dieser App.',
  wrongPassword: 'Das Passwort ist falsch oder die Datei ist beschädigt.',
  invalidContent: 'Der Inhalt des Backups ist ungültig. Es wurde nichts übernommen.',
};

function formatInstant(instant: number): string {
  const { date, minutes } = instantToBerlin(instant);
  return `${formatDate(date)}, ${formatTime(minutes)}`;
}

interface BackupSectionProps {
  data: AppData;
  onRestored: () => void;
}

export function BackupSection({ data, onRestored }: BackupSectionProps) {
  const { lastBackupAt } = data.settings;
  return (
    <section className="card" aria-label="Backup">
      <h2>Backup</h2>
      <p>Letztes Backup: {lastBackupAt === null ? 'noch keins' : formatInstant(lastBackupAt)}</p>
      <ExportForm data={data} />
      <ImportForm data={data} onRestored={onRestored} />
    </section>
  );
}

function ExportForm({ data }: { data: AppData }) {
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const isLongEnough = password.length >= MIN_PASSWORD_LENGTH;
  const canExport = isLongEnough && password === repeated;

  async function exportBackup() {
    const now = Date.now();
    const text = await encryptBackup(data, password, now);
    downloadFile(text, `fahrstunden-backup-${instantToBerlin(now).date}.json`, 'application/json');
    await updateSettings({ lastBackupAt: now });
    setPassword('');
    setRepeated('');
    setDone(true);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canExport) run(exportBackup);
      }}
    >
      <h3>Sichern</h3>
      <p className="muted">Merke dir das Passwort gut. Ohne Passwort lässt sich das Backup nicht mehr öffnen.</p>
      <label className="field">
        Neues Passwort (mindestens {MIN_PASSWORD_LENGTH} Zeichen)
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => { setDone(false); setPassword(e.target.value); }} />
      </label>
      <label className="field">
        Passwort wiederholen
        <input type="password" autoComplete="new-password" value={repeated} onChange={(e) => setRepeated(e.target.value)} />
      </label>
      {isLongEnough && repeated !== '' && password !== repeated && <ErrorText text="Die Passwörter stimmen nicht überein." />}
      <ErrorText text={error} />
      <button type="submit" className="primary" disabled={!canExport || busy}>Backup herunterladen</button>
      <p role="status">{done && 'Backup erstellt. Prüfe, ob die Datei gespeichert wurde, und lege sie an einem sicheren Ort ab.'}</p>
    </form>
  );
}

function ImportForm({ data, onRestored }: BackupSectionProps) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [content, setContent] = useState<BackupContent | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();

  async function openBackup(selected: File) {
    setImportError(null);
    setDone(false);
    if (selected.size > MAX_BACKUP_BYTES) {
      setImportError('Die Datei ist zu groß.');
      return;
    }
    try {
      setContent(await decryptBackup(await selected.text(), password));
    } catch (reason) {
      if (!(reason instanceof BackupError)) throw reason;
      setImportError(IMPORT_ERRORS[reason.reason]);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (file) run(() => openBackup(file));
      }}
    >
      <h3>Einspielen</h3>
      <label className="field">
        Backup-Datei
        <input type="file" accept=".json,application/json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <label className="field">
        Passwort des Backups
        <input type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <ErrorText text={importError ?? error} />
      <button type="submit" disabled={!file || password === '' || busy}>Backup prüfen</button>
      <p role="status">{done && 'Backup eingespielt.'}</p>

      {content && (
        <ConfirmDialog
          title="Backup einspielen?"
          confirmLabel="Alles ersetzen"
          onConfirm={async () => {
            await replaceAll(content.data);
            setPassword('');
            setDone(true);
            onRestored();
          }}
          onClose={() => setContent(null)}
        >
          <p>Backup vom {formatInstant(content.createdAt)}:</p>
          <Counts data={content.data} />
          <p>Auf diesem Gerät sind jetzt:</p>
          <Counts data={data} />
          <p><strong>Alle jetzigen Daten auf diesem Gerät werden ersetzt.</strong></p>
        </ConfirmDialog>
      )}
    </form>
  );
}

function Counts({ data }: { data: AppData }) {
  return (
    <ul>
      <li>Schüler: {data.students.length}</li>
      <li>Termine: {data.appointments.length}</li>
      <li>Sperrzeiten: {data.blocks.length}</li>
    </ul>
  );
}

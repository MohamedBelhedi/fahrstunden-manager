import { useState } from 'react';
import { deleteStudent, saveStudent } from '../data/repository';
import { LIMITS, type AppData, type Student } from '../data/schema';
import { cleanName, nameKey, normalizePhone } from '../domain/person';
import { ConfirmDialog, Dialog, ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';

type OpenDialog = { kind: 'edit'; student: Student | null } | { kind: 'delete'; student: Student } | null;

export function StudentsView({ data }: { data: AppData }) {
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const close = () => setDialog(null);

  const query = nameKey(search, '');
  const students = data.students
    .filter((student) => nameKey(student.firstName, student.lastName).includes(query))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'de'),
    );

  return (
    <>
      <button type="button" className="primary" onClick={() => setDialog({ kind: 'edit', student: null })}>
        Schüler hinzufügen
      </button>
      {data.students.length > 0 && (
        <label className="field">
          Suchen
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      )}
      {students.length === 0 && (
        <p className="card">{data.students.length === 0 ? 'Noch keine Schüler eingetragen.' : 'Kein Schüler gefunden.'}</p>
      )}
      <ul className="people">
        {students.map((student) => (
          <li key={student.id} className="card">
            <h2>
              {student.firstName} {student.lastName}
              {!student.active && ' (inaktiv)'}
            </h2>
            {student.phone && <p>{student.phone}</p>}
            {student.note && <p className="muted">{student.note}</p>}
            <div className="choices">
              <button type="button" aria-label={`${student.firstName} ${student.lastName} bearbeiten`} onClick={() => setDialog({ kind: 'edit', student })}>
                Bearbeiten
              </button>
              <button type="button" aria-label={`${student.firstName} ${student.lastName} löschen`} onClick={() => setDialog({ kind: 'delete', student })}>
                Löschen
              </button>
            </div>
          </li>
        ))}
      </ul>

      {dialog?.kind === 'edit' && <StudentDialog students={data.students} student={dialog.student} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Schüler löschen?"
          confirmLabel="Endgültig löschen"
          onConfirm={() => deleteStudent(dialog.student.id)}
          onClose={close}
        >
          <p>
            {dialog.student.firstName} {dialog.student.lastName} wird mit allen Wünschen, Terminen und Nachrichten
            gelöscht. Das lässt sich nicht rückgängig machen.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

const EMPTY: Omit<Student, 'id'> = { firstName: '', lastName: '', phone: '', note: '', active: true };

function StudentDialog({ students, student, onClose }: { students: Student[]; student: Student | null; onClose: () => void }) {
  const [form, setForm] = useState<Omit<Student, 'id'>>(student ?? EMPTY);
  const { busy, error, run } = useAction();

  const firstName = cleanName(form.firstName);
  const lastName = cleanName(form.lastName);
  const phone = form.phone.trim() === '' ? '' : normalizePhone(form.phone);
  const canSave = firstName !== '' && lastName !== '' && phone !== null;
  const isDuplicate =
    canSave &&
    students.some(
      (other) => other.id !== student?.id && nameKey(other.firstName, other.lastName) === nameKey(firstName, lastName),
    );

  return (
    <Dialog title={student ? 'Schüler bearbeiten' : 'Schüler hinzufügen'} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSave) return;
          run(async () => {
            await saveStudent({
              id: student?.id ?? crypto.randomUUID(),
              firstName, lastName, phone, note: form.note.trim(), active: form.active,
            });
            onClose();
          });
        }}
      >
        <label className="field">
          Vorname
          <input required maxLength={LIMITS.name} autoComplete="off" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
        </label>
        <label className="field">
          Nachname
          <input required maxLength={LIMITS.name} autoComplete="off" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
        </label>
        <label className="field">
          Telefonnummer (optional)
          <input type="tel" maxLength={30} autoComplete="off" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </label>
        {phone === null && <ErrorText text="Diese Telefonnummer ist nicht gültig. Beispiel: 0170 1234567" />}
        <label className="field">
          Notiz (optional)
          <textarea rows={3} maxLength={LIMITS.note} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </label>
        <label className="choice wide">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Aktiv
        </label>
        {isDuplicate && (
          <p className="warning" role="status">Es gibt schon einen Schüler mit diesem Namen. Du kannst trotzdem speichern.</p>
        )}
        <ErrorText text={error} />
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={!canSave || busy}>Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}

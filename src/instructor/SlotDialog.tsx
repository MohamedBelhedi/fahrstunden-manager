import { useState } from 'react';
import { countInWeek, findProblems, newAppointment, placeAppointment, studentName, wishersOf } from '../data/planning';
import type { AppData } from '../data/schema';
import { formatLongDate, formatTime, mondayOf, parseTime } from '../domain/time';
import type { Slot } from '../links/slots';
import { Dialog, ErrorText } from '../ui/Dialog';
import { problemList } from '../ui/problems';
import { useAction } from '../ui/useAction';

/** Enters a fixed appointment. Students who want this time come first. */
export function SlotDialog({ data, slot, now, onClose }: { data: AppData; slot: Slot; now: number; onClose: () => void }) {
  const [startText, setStartText] = useState(formatTime(slot.start));
  const [endText, setEndText] = useState(formatTime(slot.end));
  const start = parseTime(startText);
  const end = parseTime(endText);
  const wishers = wishersOf(data, slot);
  const [studentId, setStudentId] = useState(wishers.length === 1 ? wishers[0]! : '');
  const { busy, error, run } = useAction();

  const chosen = start === null || end === null ? null : { date: slot.date, start, end };
  const problems = chosen && studentId ? findProblems(data, [newAppointment(studentId, chosen)], now) : [];
  const others = data.students
    .filter((student) => student.active && !wishers.includes(student.id))
    .sort((a, b) => a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de'));
  const option = (id: string) => (
    <option key={id} value={id}>
      {studentName(data, id)} ({countInWeek(data.appointments, id, mondayOf(slot.date))} von {data.settings.maxPerWeek} fest)
    </option>
  );

  return (
    <Dialog title={`Termin am ${formatLongDate(slot.date)}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!chosen || !studentId) return;
          run(async () => {
            await placeAppointment(studentName(data, studentId), studentId, chosen);
            onClose();
          });
        }}
      >
        {wishers.length > 1 && (
          <p className="warning">
            <strong>{wishers.length} wollen diesen Termin:</strong>{' '}
            {wishers.map((id) => studentName(data, id)).join(', ')}. Du entscheidest.
          </p>
        )}
        {data.students.length === 0 && <p>Lege zuerst einen <a href="#/schueler">Schüler</a> an.</p>}
        <label className="field">
          Schüler
          <select required value={studentId} onChange={(event) => setStudentId(event.target.value)}>
            <option value="">Bitte wählen</option>
            {wishers.length > 0 && <optgroup label="Wünschen diese Zeit">{wishers.map(option)}</optgroup>}
            {others.length > 0 && <optgroup label="Alle anderen">{others.map(({ id }) => option(id))}</optgroup>}
          </select>
        </label>
        <div className="row">
          <label className="field">
            Von
            <input type="time" required value={startText} onChange={(event) => setStartText(event.target.value)} />
          </label>
          <label className="field">
            Bis
            <input type="time" required value={endText} onChange={(event) => setEndText(event.target.value)} />
          </label>
        </div>
        <ErrorText text={problems.length > 0 ? `Nicht möglich: ${problemList(problems)}.` : error} />
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={!chosen || !studentId || problems.length > 0 || busy}>
            Fest eintragen
          </button>
        </div>
      </form>
    </Dialog>
  );
}

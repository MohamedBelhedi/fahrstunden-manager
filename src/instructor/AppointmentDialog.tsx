import { useState } from 'react';
import {
  cancelAppointment, changeAppointment, findProblems, studentName, swapAppointments, swapped,
} from '../data/planning';
import type { AppData, StoredAppointment } from '../data/schema';
import { addDays, berlinToInstant, formatLongDate, formatTime, mondayOf, parseTime } from '../domain/time';
import { slotKey, type Slot } from '../links/slots';
import { Dialog, ErrorText } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { problemList } from '../ui/problems';
import { useAction } from '../ui/useAction';
import { buildDayView } from './dayView';
import { wishLabel } from './RequestList';

const STEP = 15;

interface AppointmentDialogProps {
  data: AppData;
  appointment: StoredAppointment;
  now: number;
  onClose: () => void;
}

/** Everything that dragging can do, with buttons and fields. */
export function AppointmentDialog({ data, appointment, now, onClose }: AppointmentDialogProps) {
  const name = studentName(data, appointment.studentId);
  const [date, setDate] = useState(appointment.date);
  const [startText, setStartText] = useState(formatTime(appointment.start));
  const [endText, setEndText] = useState(formatTime(appointment.end));
  const [otherId, setOtherId] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [withMessage, setWithMessage] = useState(appointment.announced !== null);
  const { busy, error, run } = useAction();

  const monday = mondayOf(appointment.date);
  // This and the next week, without the free Sunday.
  const dates = Array.from({ length: 14 }, (_, offset) => addDays(monday, offset)).filter((_, index) => index % 7 !== 6);
  const start = parseTime(startText);
  const end = parseTime(endText);
  const chosen: Slot | null = start === null || end === null ? null : { date, start, end };
  const problems = chosen ? findProblems(data, [{ ...appointment, ...chosen }], now) : [];
  const isChanged = chosen !== null && slotKey(chosen) !== slotKey(appointment);

  const freeSlots = dates.slice(0, 6).flatMap((day) =>
    (buildDayView(data, day)?.timeline ?? [])
      .filter((entry) => entry.kind === 'free' && berlinToInstant(day, entry.start) > now)
      .map((entry): Slot => ({ date: day, start: entry.start, end: entry.start + appointment.end - appointment.start })),
  );
  const others = data.appointments
    .filter((a) => a.status === 'confirmed' && a.id !== appointment.id && mondayOf(a.date) === monday && berlinToInstant(a.date, a.start) > now)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const other = others.find((a) => a.id === otherId);
  const swapProblems = other ? findProblems(data, swapped(appointment, other), now) : [];

  function shift(startDelta: number, endDelta: number) {
    if (start === null || end === null) return;
    const clamp = (value: number) => Math.min(Math.max(value, 0), 24 * 60 - 1);
    setStartText(formatTime(clamp(start + startDelta)));
    setEndText(formatTime(clamp(end + endDelta)));
  }
  const finish = (action: () => Promise<void>) =>
    run(async () => {
      await action();
      onClose();
    });

  if (isCancelling) {
    return (
      <Dialog title="Termin absagen?" onClose={onClose}>
        <p>
          {name}, {formatLongDate(appointment.date)}, {rangeLabel(appointment)}. Der Termin wird nicht berechnet und zählt
          nicht mehr mit.
        </p>
        <label className="choice wide">
          <input type="checkbox" checked={withMessage} onChange={(event) => setWithMessage(event.target.checked)} />
          Nachricht „Termin fällt aus“ vorbereiten
        </label>
        <p className="muted">Ohne Nachricht, wenn der Schüler von diesem Termin noch nichts weiß.</p>
        <ErrorText text={error} />
        <div className="actions">
          <button type="button" onClick={() => setIsCancelling(false)}>Zurück</button>
          <button
            type="button" className="danger" disabled={busy}
            onClick={() => finish(() => cancelAppointment(name, appointment.id, withMessage))}
          >
            Termin absagen
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={name} onClose={onClose}>
      <p>{formatLongDate(appointment.date)}, {rangeLabel(appointment)}</p>
      <p className="muted">
        {appointment.announced
          ? 'Der Schüler kennt diesen Termin. Bei einer Änderung wird eine Nachricht vorbereitet und er darf bei neuem Beginn kostenlos absagen.'
          : 'Der Schüler weiß von diesem Termin noch nichts.'}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen) finish(() => changeAppointment(name, appointment.id, chosen));
        }}
      >
        {freeSlots.length > 0 && (
          <label className="field">
            Auf einen freien Termin verschieben
            <select
              value={chosen ? slotKey(chosen) : ''}
              onChange={(event) => {
                const slot = freeSlots.find((free) => slotKey(free) === event.target.value);
                if (!slot) return;
                setDate(slot.date);
                setStartText(formatTime(slot.start));
                setEndText(formatTime(slot.end));
              }}
            >
              <option value="">Bitte wählen</option>
              {freeSlots.map((slot) => <option key={slotKey(slot)} value={slotKey(slot)}>{wishLabel(slot)}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          Tag
          <select value={date} onChange={(event) => setDate(event.target.value)}>
            {dates.map((option) => <option key={option} value={option}>{formatLongDate(option)}</option>)}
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
        <div className="choices hours">
          <button type="button" onClick={() => shift(-STEP, -STEP)}>15 min früher</button>
          <button type="button" onClick={() => shift(STEP, STEP)}>15 min später</button>
          <button type="button" onClick={() => shift(0, -STEP)}>15 min kürzer</button>
          <button type="button" onClick={() => shift(0, STEP)}>15 min länger</button>
        </div>
        <ErrorText text={isChanged && problems.length > 0 ? `Nicht möglich: ${problemList(problems)}.` : null} />
        <div className="actions">
          <button type="submit" className="primary" disabled={!isChanged || problems.length > 0 || busy}>Änderung speichern</button>
        </div>
      </form>

      {others.length > 0 && (
        <>
          <label className="field">
            Tauschen mit
            <select value={otherId} onChange={(event) => setOtherId(event.target.value)}>
              <option value="">Bitte wählen</option>
              {others.map((a) => <option key={a.id} value={a.id}>{studentName(data, a.studentId)}, {wishLabel(a)}</option>)}
            </select>
          </label>
          <ErrorText text={swapProblems.length > 0 ? `Tausch nicht möglich: ${problemList(swapProblems)}.` : null} />
          <button
            type="button" disabled={!other || swapProblems.length > 0 || busy}
            onClick={() => finish(() => swapAppointments(appointment.id, otherId))}
          >
            Tauschen
          </button>
        </>
      )}
      <ErrorText text={error} />
      <div className="actions">
        <button type="button" onClick={() => setIsCancelling(true)}>Termin absagen …</button>
        <button type="button" onClick={onClose}>Schließen</button>
      </div>
    </Dialog>
  );
}

import { useState } from 'react';
import { applyDayChange } from '../data/repository';
import type { AppData, StoredAppointment } from '../data/schema';
import {
  ALLOWED_DAY_STARTS, createDayPlan, findAffectedAppointments, generateSlots, latestEnd,
  validateDayPlan, type DayPlan, type DayPlanError,
} from '../domain/schedule';
import { formatLongDate, formatTime, parseTime } from '../domain/time';
import { AffectedAppointments } from './AffectedAppointments';
import type { DayView } from './dayView';
import { Dialog, ErrorText } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { useAction } from '../ui/useAction';

const STEP = 15;

const ERROR_TEXTS: Record<DayPlanError, string> = {
  sundayIsFree: 'Sonntag ist frei.',
  startNotAllowed: 'Der Beginn muss 08:00 oder 08:30 sein.',
  endBeforeStart: 'Das Ende muss nach dem Beginn liegen.',
  endTooLate: 'Freitag endet spätestens um 17:30, Samstag spätestens um 13:00.',
  breakMissing: 'Trage eine Pause ein.',
  breakNotAllowed: 'Samstag hat keine Pause.',
  breakInvalid: 'Die Pause muss innerhalb der Arbeitszeit liegen und nach ihrem Beginn enden.',
};

interface Form {
  start: number;
  end: string;
  breakStart: string;
  breakEnd: string;
}

function toForm(plan: DayPlan): Form {
  return {
    start: plan.start,
    end: formatTime(plan.end),
    breakStart: plan.break ? formatTime(plan.break.start) : '',
    breakEnd: plan.break ? formatTime(plan.break.end) : '',
  };
}

function toPlan(form: Form, original: DayPlan): DayPlan | null {
  const end = parseTime(form.end);
  if (end === null) return null;
  if (!original.break) return { date: original.date, start: form.start, end, break: null };
  const breakStart = parseTime(form.breakStart);
  const breakEnd = parseTime(form.breakEnd);
  if (breakStart === null || breakEnd === null) return null;
  return { date: original.date, start: form.start, end, break: { start: breakStart, end: breakEnd } };
}

export function DayDialog({ data, day, onClose }: { data: AppData; day: DayView; onClose: () => void }) {
  const { date } = day.plan;
  const [form, setForm] = useState(() => toForm(day.plan));
  const { busy, error, run } = useAction();

  const plan = toPlan(form, day.plan);
  const errors = plan ? validateDayPlan(plan) : [];
  const isValid = plan !== null && errors.length === 0;
  const affected: StoredAppointment[] = isValid
    ? day.confirmed.filter((a) => findAffectedAppointments(plan, day.blocks, [a]).length > 0)
    : [];
  const slots = isValid ? generateSlots(plan, day.blocks, data.settings.work.lessonMinutes) : [];
  const defaultPlan = createDayPlan(date, data.settings.work);

  function shiftBreak(startBy: number, endBy: number) {
    const start = parseTime(form.breakStart);
    const end = parseTime(form.breakEnd);
    if (start === null || end === null) return;
    const next = { start: start + startBy, end: end + endBy };
    if (next.start < 0 || next.end >= 24 * 60 || next.start >= next.end) return;
    setForm({ ...form, breakStart: formatTime(next.start), breakEnd: formatTime(next.end) });
  }

  return (
    <Dialog title={formatLongDate(date)} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!isValid) return;
          run(async () => {
            await applyDayChange({ date, plan, confirmedAffectedIds: affected.map((a) => a.id) });
            onClose();
          });
        }}
      >
        <fieldset>
          <legend>Beginn</legend>
          <div className="choices">
            {ALLOWED_DAY_STARTS.map((start) => (
              <label key={start} className="choice">
                <input
                  type="radio"
                  name="start"
                  checked={form.start === start}
                  onChange={() => setForm({ ...form, start })}
                />
                {formatTime(start)}
              </label>
            ))}
          </div>
        </fieldset>

        {day.plan.break && (
          <fieldset>
            <legend>Pause</legend>
            <div className="row">
              <label>
                von
                <input type="time" value={form.breakStart} onChange={(e) => setForm({ ...form, breakStart: e.target.value })} />
              </label>
              <label>
                bis
                <input type="time" value={form.breakEnd} onChange={(e) => setForm({ ...form, breakEnd: e.target.value })} />
              </label>
            </div>
            <div className="choices">
              <button type="button" onClick={() => shiftBreak(-STEP, -STEP)}>15 min früher</button>
              <button type="button" onClick={() => shiftBreak(STEP, STEP)}>15 min später</button>
              <button type="button" onClick={() => shiftBreak(0, -STEP)}>15 min kürzer</button>
              <button type="button" onClick={() => shiftBreak(0, STEP)}>15 min länger</button>
            </div>
          </fieldset>
        )}

        <label className="field">
          Ende{latestEnd(date) !== 24 * 60 && ` (spätestens ${formatTime(latestEnd(date) ?? 0)})`}
          <input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
        </label>

        {plan === null && <ErrorText text="Fülle alle Zeiten aus." />}
        {errors.map((code) => <ErrorText key={code} text={ERROR_TEXTS[code]} />)}

        {isValid && (
          <div className="preview">
            <strong>Vorschau: {slots.length} Termine</strong>
            <p>{slots.map(rangeLabel).join(', ') || 'Keine Termine möglich'}</p>
          </div>
        )}
        <AffectedAppointments data={data} affected={affected} />
        <ErrorText text={error} />

        <div className="actions">
          {defaultPlan && <button type="button" onClick={() => setForm(toForm(defaultPlan))}>Standardzeiten</button>}
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="submit" className={affected.length > 0 ? 'danger' : 'primary'} disabled={!isValid || busy}>
            {affected.length > 0 ? 'Speichern und Termine absagen' : 'Speichern'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

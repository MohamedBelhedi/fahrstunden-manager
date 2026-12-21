import { useState } from 'react';
import { applyDayChange, type NewBlock } from '../data/repository';
import { LIMITS, type AppData } from '../data/schema';
import { hourCells, mergeRanges } from '../domain/blocking';
import { findAffectedAppointments } from '../domain/schedule';
import { formatLongDate } from '../domain/time';
import { examMessage } from '../messages/messages';
import { AffectedAppointments } from './AffectedAppointments';
import type { DayView } from './dayView';
import { Dialog, ErrorText } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { useAction } from '../ui/useAction';

const REASONS = ['Urlaub', 'Krank', 'Sonstiges'] as const;

interface BlockDialogProps {
  data: AppData;
  day: DayView;
  type: 'exam' | 'unavailable';
  onClose: () => void;
}

export function BlockDialog({ data, day, type, onClose }: BlockDialogProps) {
  const { date } = day.plan;
  const cells = hourCells(day.plan);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [reason, setReason] = useState<(typeof REASONS)[number]>('Urlaub');
  const [customReason, setCustomReason] = useState('');
  const { busy, error, run } = useAction();

  const note = type === 'exam' ? '' : reason === 'Sonstiges' ? customReason.trim() || reason : reason;
  const ranges = mergeRanges(cells.filter((cell) => selected.has(cell.start)));
  const newBlocks: NewBlock[] = ranges.map((range) => ({ ...range, type, note }));
  const allBlocks = [...day.blocks, ...ranges.map((range) => ({ ...range, date }))];
  const affected = day.confirmed.filter((a) => findAffectedAppointments(day.plan, allBlocks, [a]).length > 0);
  const isWholeDay = selected.size === cells.length;

  function toggle(start: number) {
    const next = new Set(selected);
    if (!next.delete(start)) next.add(start);
    setSelected(next);
  }

  return (
    <Dialog title={`${type === 'exam' ? 'Prüfung' : 'Zeit sperren'} am ${formatLongDate(date)}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(async () => {
            await applyDayChange({ date, addBlocks: newBlocks, confirmedAffectedIds: affected.map((a) => a.id) });
            onClose();
          });
        }}
      >
        {type === 'unavailable' && (
          <>
            <label className="field">
              Grund (nur für dich sichtbar)
              <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
                {REASONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
            {reason === 'Sonstiges' && (
              <label className="field">
                Notiz (optional)
                <input maxLength={LIMITS.note} value={customReason} onChange={(e) => setCustomReason(e.target.value)} />
              </label>
            )}
          </>
        )}

        <fieldset>
          <legend>Welche Zeit?</legend>
          <label className="choice wide">
            <input
              type="checkbox"
              checked={isWholeDay}
              onChange={() => setSelected(new Set(isWholeDay ? [] : cells.map((cell) => cell.start)))}
            />
            Ganzer Tag
          </label>
          <div className="choices hours">
            {cells.map((cell) => (
              <label key={cell.start} className="choice">
                <input type="checkbox" checked={selected.has(cell.start)} onChange={() => toggle(cell.start)} />
                {rangeLabel(cell)}
              </label>
            ))}
          </div>
        </fieldset>

        {ranges.length > 0 && (
          <div className="preview">
            <strong>Vorschau: gesperrt {ranges.map(rangeLabel).join(', ')}</strong>
            <p>Schüler sehen „{type === 'exam' ? 'Prüfung' : 'nicht verfügbar'}“.</p>
            {type === 'exam' && ranges.map((range) => (
              <p key={range.start}>Nachricht an alle: „{examMessage(data.settings.messages, date, range)}“</p>
            ))}
          </div>
        )}
        <AffectedAppointments data={data} affected={affected} />
        <ErrorText text={error} />

        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="submit" className={affected.length > 0 ? 'danger' : 'primary'} disabled={ranges.length === 0 || busy}>
            {affected.length > 0 ? 'Sperren und Termine absagen' : 'Sperren'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

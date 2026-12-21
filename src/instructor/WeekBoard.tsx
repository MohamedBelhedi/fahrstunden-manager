import { useState } from 'react';
import {
  changeAppointment, placeAppointment, studentName, swapAppointments, wishersOf,
} from '../data/planning';
import { deleteBlock } from '../data/repository';
import type { AppData, StoredAppointment, StoredBlock } from '../data/schema';
import { isExamDay } from '../domain/blocking';
import {
  addDays, berlinToInstant, formatDate, formatLongDate, formatTime, instantToBerlin, weekdayName, type LocalDate,
} from '../domain/time';
import { slotKey, type Slot } from '../links/slots';
import { ConfirmDialog } from '../ui/Dialog';
import { rangeLabel } from '../ui/labels';
import { useAction } from '../ui/useAction';
import { AppointmentDialog } from './AppointmentDialog';
import { BlockDialog } from './BlockDialog';
import { DayDialog } from './DayDialog';
import { buildDayView, type DayView, type TimelineEntry } from './dayView';
import { blockLabel } from './labels';
import { RequestList } from './RequestList';
import { SlotDialog } from './SlotDialog';
import { Handle } from './Handle';
import { UndoBar } from './UndoBar';
import { useDrag, type DragView, type StartDrag } from './useDrag';

type OpenDialog =
  | { kind: 'day' | 'exam' | 'unavailable'; date: LocalDate }
  | { kind: 'deleteBlock'; block: StoredBlock }
  | { kind: 'slot'; slot: Slot }
  | { kind: 'appointment'; appointment: StoredAppointment }
  | null;

interface WeekBoardProps {
  data: AppData;
  monday: LocalDate;
  now: number;
  withRequests?: boolean;
}

/** The week with everything that can be changed in it. */
export function WeekBoard({ data, monday, now, withRequests = false }: WeekBoardProps) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { busy, error, run } = useAction();
  const drag = useDrag(drop);

  const days = [0, 1, 2, 3, 4, 5]
    .map((offset) => buildDayView(data, addDays(monday, offset)))
    .filter((day) => day !== null);
  const dialogDay = dialog && 'date' in dialog ? buildDayView(data, dialog.date) : null;
  const close = () => setDialog(null);

  function drop({ source, over, minutes }: DragView) {
    if (source.kind === 'length') {
      const { id, date, start, end } = source.appointment;
      if (start + minutes !== end) run(() => changeAppointment(source.name, id, { date, start, end: start + minutes }));
      return;
    }
    if (over === null) return;
    const entries = days.flatMap(({ plan, timeline }) => timeline.map((entry) => ({ entry, date: plan.date })));
    const target = entries.find(({ entry, date }) => dropKey(entry, date) === over);
    if (!target) return;
    const { entry, date } = target;
    const range = source.kind === 'wish' ? source.slot : source.appointment;
    const slot = { date, start: entry.start, end: entry.start + range.end - range.start };

    if (source.kind === 'wish') run(() => placeAppointment(source.name, source.studentId, slot));
    else if (entry.kind !== 'appointment') run(() => changeAppointment(source.name, source.appointment.id, slot));
    else if (entry.appointment.id !== source.appointment.id) {
      run(() => swapAppointments(source.appointment.id, entry.appointment.id));
    }
  }

  return (
    <>
      {withRequests && (
        <RequestList
          data={data}
          weekId={monday}
          now={now}
          busy={busy}
          onPlace={(studentId, slot) => run(() => placeAppointment(studentName(data, studentId), studentId, slot))}
          onDrag={drag.start}
        />
      )}
      <div className="week">
        {days.map((day) => (
          <DayCard key={day.plan.date} data={data} day={day} now={now} drag={drag.view} onDrag={drag.start} onOpen={setDialog} />
        ))}
      </div>

      <UndoBar error={error} />
      {drag.view && <DragLabel view={drag.view} />}

      {dialog?.kind === 'slot' && <SlotDialog data={data} slot={dialog.slot} now={now} onClose={close} />}
      {dialog?.kind === 'appointment' && (
        <AppointmentDialog data={data} appointment={dialog.appointment} now={now} onClose={close} />
      )}
      {dialogDay && dialog?.kind === 'day' && <DayDialog data={data} day={dialogDay} onClose={close} />}
      {dialogDay && (dialog?.kind === 'exam' || dialog?.kind === 'unavailable') && (
        <BlockDialog data={data} day={dialogDay} type={dialog.kind} onClose={close} />
      )}
      {dialog?.kind === 'deleteBlock' && (
        <ConfirmDialog
          title="Sperrzeit aufheben?"
          confirmLabel="Aufheben"
          onConfirm={() => deleteBlock(dialog.block.id)}
          onClose={close}
        >
          <p>
            {blockLabel(dialog.block)} am {formatLongDate(dialog.block.date)}, {rangeLabel(dialog.block)}. Bereits
            abgesagte Termine bleiben abgesagt.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

function dropKey(entry: TimelineEntry, date: LocalDate): string | undefined {
  if (entry.kind === 'free') return slotKey({ date, start: entry.start, end: entry.end });
  return entry.kind === 'appointment' ? entry.appointment.id : undefined;
}

function DragLabel({ view: { source, x, y, minutes } }: { view: DragView }) {
  const text =
    source.kind === 'length'
      ? `bis ${formatTime(Math.min(source.appointment.start + minutes, 24 * 60))} (${minutes} min)`
      : source.name;
  return <div className="drag-label" style={{ left: x, top: y }} aria-hidden="true">{text}</div>;
}

interface DayCardProps {
  data: AppData;
  day: DayView;
  now: number;
  drag: DragView | null;
  onDrag: StartDrag;
  onOpen: (dialog: OpenDialog) => void;
}

function DayCard({ data, day, now, drag, onDrag, onOpen }: DayCardProps) {
  const { date } = day.plan;
  const isPast = date < instantToBerlin(now).date;
  const free = day.timeline.filter((entry) => entry.kind === 'free');
  const firstFree = free.find((entry) => berlinToInstant(date, entry.start) > now);
  const defaultSlot = firstFree ?? { start: day.plan.start, end: day.plan.start + data.settings.work.lessonMinutes };
  return (
    <section className="card day" aria-label={formatLongDate(date)}>
      <header>
        <h2>{weekdayName(date)}</h2>
        <span>{formatDate(date)}</span>
      </header>
      <p className="muted">{rangeLabel(day.plan)} · {free.length} frei</p>
      <ul className="timeline">
        {day.timeline.map((entry) => {
          const key = dropKey(entry, date);
          const hasStarted = berlinToInstant(date, entry.start) <= now;
          const isTarget = drag !== null && key !== undefined && drag.over === key;
          return (
            <li
              key={entry.kind === 'block' ? entry.block.id : key ?? `${entry.kind}-${entry.start}`}
              className={`${entry.kind}${isTarget ? ' target' : ''}`}
              data-drop={hasStarted ? undefined : key}
            >
              {entry.kind === 'appointment' && !hasStarted && (
                <Handle
                  symbol="⠿" title="Ziehen zum Verschieben oder Tauschen" onDrag={onDrag}
                  source={{ kind: 'appointment', appointment: entry.appointment, name: entry.studentName }}
                />
              )}
              <span className="time">{rangeLabel(entry)}</span>
              <span className="what">{entryLabel(entry)}</span>
              {entry.kind === 'free' && !hasStarted && (
                <>
                  <button
                    type="button" className="small" aria-label={`${rangeLabel(entry)} vergeben`}
                    onClick={() => onOpen({ kind: 'slot', slot: { date, start: entry.start, end: entry.end } })}
                  >
                    Vergeben
                  </button>
                  <Wishers data={data} slot={{ date, start: entry.start, end: entry.end }} />
                </>
              )}
              {entry.kind === 'appointment' && !isPast && (
                <>
                  <button
                    type="button" className="small" aria-label={`${entry.studentName} ${rangeLabel(entry)} ändern`}
                    onClick={() => onOpen({ kind: 'appointment', appointment: entry.appointment })}
                  >
                    Ändern
                  </button>
                  <Handle
                    symbol="↕" title="Ziehen für länger oder kürzer" onDrag={onDrag}
                    source={{ kind: 'length', appointment: entry.appointment, name: entry.studentName }}
                  />
                </>
              )}
              {entry.kind === 'block' && !isPast && (
                <button
                  type="button"
                  className="small"
                  aria-label={`${entryLabel(entry)} ${rangeLabel(entry)} aufheben`}
                  onClick={() => onOpen({ kind: 'deleteBlock', block: entry.block })}
                >
                  Aufheben
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!isPast && (
        <div className="choices">
          <button type="button" onClick={() => onOpen({ kind: 'day', date })}>Zeiten</button>
          {isExamDay(date) && <button type="button" onClick={() => onOpen({ kind: 'exam', date })}>Prüfung</button>}
          <button type="button" onClick={() => onOpen({ kind: 'unavailable', date })}>Sperren</button>
          <button
            type="button"
            onClick={() => onOpen({ kind: 'slot', slot: { date, start: defaultSlot.start, end: defaultSlot.end } })}
          >
            Termin eintragen
          </button>
        </div>
      )}
    </section>
  );
}

function Wishers({ data, slot }: { data: AppData; slot: Slot }) {
  const names = wishersOf(data, slot).map((id) => studentName(data, id));
  if (names.length === 0) return null;
  return (
    <span className={names.length > 1 ? 'wishers contested' : 'wishers'}>
      {names.length > 1 ? `⚠ ${names.length} wollen diesen Termin: ` : 'Wunsch: '}
      {names.join(', ')}
    </span>
  );
}

function entryLabel(entry: TimelineEntry): string {
  switch (entry.kind) {
    case 'free':
      return 'Frei';
    case 'break':
      return 'Pause';
    case 'block':
      return blockLabel(entry.block);
    case 'appointment':
      return entry.studentName;
  }
}

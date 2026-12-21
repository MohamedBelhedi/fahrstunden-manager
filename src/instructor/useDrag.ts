import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { StoredAppointment } from '../data/schema';
import type { Slot } from '../links/slots';

export type DragSource =
  | { kind: 'wish'; studentId: string; name: string; slot: Slot }
  | { kind: 'appointment'; appointment: StoredAppointment; name: string }
  | { kind: 'length'; appointment: StoredAppointment; name: string };

export interface DragView {
  source: DragSource;
  x: number;
  y: number;
  /** Value of the data-drop attribute below the pointer. */
  over: string | null;
  /** Only for changing the length. */
  minutes: number;
}

const STEP_MINUTES = 15;
const PIXELS_PER_STEP = 16;
const SCROLL_ZONE = 90;
const SCROLL_SPEED = 9;

/**
 * Dragging with pointer events, because HTML drag-and-drop does not work reliably with touch.
 * Handles need `touch-action: none`. Every drag has buttons as an alternative.
 */
export function useDrag(onDrop: (view: DragView) => void) {
  const [view, setView] = useState<DragView | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  });
  useEffect(() => () => stop.current?.(), []);

  function start(event: ReactPointerEvent, source: DragSource) {
    if (event.button !== 0 || !event.isPrimary || stop.current) return;
    event.preventDefault();
    const { pointerId } = event;
    const startY = event.clientY + window.scrollY;
    const length = source.kind === 'length' ? source.appointment.end - source.appointment.start : 0;
    let x = event.clientX;
    let y = event.clientY;
    let frame = 0;

    const current = (): DragView => {
      const steps = Math.round((y + window.scrollY - startY) / PIXELS_PER_STEP);
      const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]');
      return {
        source, x, y,
        over: source.kind === 'length' ? null : target?.dataset.drop ?? null,
        minutes: Math.max(STEP_MINUTES, length + steps * STEP_MINUTES),
      };
    };
    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      ({ clientX: x, clientY: y } = move);
      setView(current());
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      ({ clientX: x, clientY: y } = up);
      const result = current();
      end();
      onDropRef.current(result);
    };
    const onCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId === pointerId) end();
    };
    const onKey = (key: KeyboardEvent) => {
      if (key.key === 'Escape') end();
    };
    const autoScroll = () => {
      const direction = y < SCROLL_ZONE ? -1 : y > window.innerHeight - SCROLL_ZONE ? 1 : 0;
      if (direction !== 0) {
        window.scrollBy(0, direction * SCROLL_SPEED);
        setView(current());
      }
      frame = requestAnimationFrame(autoScroll);
    };
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      stop.current = null;
      setView(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    stop.current = end;
    setView(current());
    frame = requestAnimationFrame(autoScroll);
  }

  return { view, start };
}

export type StartDrag = ReturnType<typeof useDrag>['start'];

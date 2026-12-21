import type { DragSource, StartDrag } from './useDrag';

/** For pointers only. Keyboard and screen reader users have the buttons and dialogs. */
export function Handle({ symbol, title, source, onDrag }: { symbol: string; title: string; source: DragSource; onDrag: StartDrag }) {
  return (
    <span className="handle" title={title} aria-hidden="true" onPointerDown={(event) => onDrag(event, source)}>
      {symbol}
    </span>
  );
}

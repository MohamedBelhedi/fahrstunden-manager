import type { AppData } from '../data/schema';
import type { LocalDate } from '../domain/time';
import type { Slot } from '../links/slots';
import { useAction } from '../ui/useAction';
import { markWeekShared, offerChanges } from './nextSteps';
import { wishLabel } from './RequestList';
import { buildWeekOffer } from './weekOffer';

const MAX_SHOWN = 4;

interface OutdatedLinkProps {
  data: AppData;
  weekId: LocalDate;
  now: number;
  onShare: () => void;
}

/** A sent link never changes. Tells the instructor when it no longer matches the plan. */
export function OutdatedLink({ data, weekId, now, onShare }: OutdatedLinkProps) {
  const { busy, error, run } = useAction();
  const changes = offerChanges(data, weekId, now);
  if (!changes) return null;
  const canShare = buildWeekOffer(data, weekId, now).freeSlots.length > 0;

  return (
    <section className="notice" aria-label="Verschickter Link ist veraltet">
      <p><strong>Dein verschickter Link ist nicht mehr aktuell.</strong></p>
      <SlotList title="Nicht mehr frei:" slots={changes.taken} />
      <SlotList title="Neu frei:" slots={changes.added} />
      <p>Schüler mit dem alten Link sehen das nicht. Doppelt vergeben kannst du trotzdem nichts.</p>
      <div className="choices">
        {canShare && <button type="button" className="primary" onClick={onShare}>Neuen Link verschicken</button>}
        <button type="button" disabled={busy} onClick={() => run(() => markWeekShared(data, weekId, now))}>Ausblenden</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function SlotList({ title, slots }: { title: string; slots: Slot[] }) {
  if (slots.length === 0) return null;
  // One more line would take as much room as the slot itself.
  const shown = slots.length > MAX_SHOWN + 1 ? slots.slice(0, MAX_SHOWN) : slots;
  return (
    <>
      <p>{title}</p>
      <ul>
        {shown.map((slot) => <li key={wishLabel(slot)}>{wishLabel(slot)}</li>)}
        {shown.length < slots.length && <li>und {slots.length - shown.length} weitere</li>}
      </ul>
    </>
  );
}

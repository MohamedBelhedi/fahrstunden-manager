import { useMemo, useState } from 'react';
import { LIMITS } from '../data/schema';
import { cleanName } from '../domain/person';
import { addDays, berlinToInstant, formatDate, formatLongDate, isWeekOver } from '../domain/time';
import { buildLink } from '../links/codec';
import { encodeRequest } from '../links/requestLink';
import { slotKey, WORKING_DAYS, type Slot } from '../links/slots';
import type { WeekOffer } from '../links/weekLink';
import { requestMessage } from '../messages/messages';
import { Dialog } from '../ui/Dialog';
import { rangeLabel, timeLabel } from '../ui/labels';
import { ShareButtons } from '../ui/ShareButtons';
import { useNow } from '../ui/useNow';
import { loadOwnName, saveOwnName } from './ownName';

const NOT_BOOKED = 'Deine Wunschtermine sind noch nicht fest. Du bekommst eine Bestätigung.';

export function WeekRequest({ offer }: { offer: WeekOffer }) {
  const now = useNow();
  const [name, setName] = useState(loadOwnName);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [isSending, setIsSending] = useState(false);

  const available = offer.freeSlots.filter((slot) => berlinToInstant(slot.date, slot.start) > now);
  const chosen = available.filter((slot) => selected.includes(slotKey(slot)));
  const firstName = cleanName(name.firstName);
  const lastName = cleanName(name.lastName);
  const hasName = firstName !== '' && lastName !== '';
  const isFull = chosen.length >= offer.maxPerWeek;

  if (isWeekOver(offer.weekId, now)) {
    return <p className="card">Diese Woche ist vorbei. Frag deinen Fahrlehrer nach dem Link für die nächste Woche.</p>;
  }
  if (available.length === 0) {
    return <p className="card">In diesem Link ist kein Termin mehr frei. Frag deinen Fahrlehrer nach einem neuen Link.</p>;
  }

  function toggle(slot: Slot) {
    const key = slotKey(slot);
    const keys = chosen.map(slotKey);
    if (keys.includes(key)) setSelected(keys.filter((other) => other !== key));
    else if (!isFull) setSelected([...keys, key]);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasName || chosen.length === 0) return;
        saveOwnName({ firstName, lastName });
        setIsSending(true);
      }}
    >
      <p>
        Woche vom {formatDate(offer.weekId)} bis {formatDate(addDays(offer.weekId, WORKING_DAYS - 1))}
      </p>
      {offer.asOf !== null && (
        <p className="muted">
          Stand: {timeLabel(offer.asOf)} Uhr. Hast du danach einen neuen Link bekommen? Dann nimm den neuen.
        </p>
      )}
      <div className="notice">
        <p><strong>{NOT_BOOKED}</strong></p>
        <p>Andere wählen vielleicht denselben Termin. Dein Fahrlehrer entscheidet.</p>
      </div>

      <section className="card" aria-label="Dein Name">
        <h2>Dein Name</h2>
        <label className="field">
          Vorname
          <input required maxLength={LIMITS.name} autoComplete="given-name" value={name.firstName} onChange={(e) => setName({ ...name, firstName: e.target.value })} />
        </label>
        <label className="field">
          Nachname
          <input required maxLength={LIMITS.name} autoComplete="family-name" value={name.lastName} onChange={(e) => setName({ ...name, lastName: e.target.value })} />
        </label>
      </section>

      {Array.from({ length: WORKING_DAYS }, (_, offset) => addDays(offer.weekId, offset)).map((date) => {
        const slots = available.filter((slot) => slot.date === date);
        const blocks = offer.blocks.filter((block) => block.date === date);
        if (slots.length === 0 && blocks.length === 0) return null;
        return (
          <section key={date} className="card" aria-label={formatLongDate(date)}>
            <h2>{formatLongDate(date)}</h2>
            {blocks.map((block) => (
              <p key={slotKey(block)} className="muted">
                {rangeLabel(block)} {block.isExam ? 'Prüfung' : 'nicht verfügbar'}
              </p>
            ))}
            <div className="choices hours">
              {slots.map((slot) => {
                const isChecked = chosen.includes(slot);
                return (
                  <label key={slotKey(slot)} className="choice">
                    <input type="checkbox" checked={isChecked} disabled={isFull && !isChecked} onChange={() => toggle(slot)} />
                    {rangeLabel(slot)}
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="send-bar">
        <p role="status">
          <strong>{chosen.length} von {offer.maxPerWeek} gewählt</strong>
          {!hasName && <span>Trage Vor- und Nachnamen ein.</span>}
          {hasName && chosen.length === 0 && <span>Wähle mindestens einen Termin.</span>}
        </p>
        <button type="submit" className="primary" disabled={!hasName || chosen.length === 0}>Senden</button>
      </div>

      {isSending && (
        <SendDialog offer={offer} firstName={firstName} lastName={lastName} slots={chosen} onClose={() => setIsSending(false)} />
      )}
    </form>
  );
}

interface SendDialogProps {
  offer: WeekOffer;
  firstName: string;
  lastName: string;
  slots: Slot[];
  onClose: () => void;
}

function SendDialog({ offer, firstName, lastName, slots, onClose }: SendDialogProps) {
  // One id per answer: pasting the same message twice must not create duplicates.
  const [id] = useState(() => crypto.randomUUID());
  const [wasShared, setWasShared] = useState(false);
  const text = useMemo(() => {
    const link = buildLink('r', encodeRequest({ id, weekId: offer.weekId, firstName, lastName, slots }));
    return requestMessage(`${firstName} ${lastName}`, slots, link);
  }, [id, offer.weekId, firstName, lastName, slots]);

  return (
    <Dialog title="Nachricht an deinen Fahrlehrer" onClose={onClose}>
      <p>Schicke diese Nachricht unverändert ab:</p>
      <p className="message">{text}</p>
      <ShareButtons text={text} phone={offer.phone} onShared={() => setWasShared(true)} />
      <div className="notice" role="status">
        <p>
          {wasShared && 'Deine Wünsche kommen erst an, wenn du die Nachricht im Messenger abgeschickt hast. '}
          <strong>{NOT_BOOKED}</strong>
        </p>
      </div>
      <div className="actions">
        <button type="button" onClick={onClose}>{wasShared ? 'Fertig' : 'Zurück'}</button>
      </div>
    </Dialog>
  );
}

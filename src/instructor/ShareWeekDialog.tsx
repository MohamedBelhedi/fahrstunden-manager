import type { AppData } from '../data/schema';
import type { LocalDate } from '../domain/time';
import { buildLink, LinkTooLongError } from '../links/codec';
import { encodeWeek } from '../links/weekLink';
import { weekMessage } from '../messages/messages';
import { Dialog, ErrorText } from '../ui/Dialog';
import { ShareButtons } from '../ui/ShareButtons';
import { markWeekShared } from './nextSteps';
import { buildWeekOffer } from './weekOffer';

interface ShareWeekDialogProps {
  data: AppData;
  weekId: LocalDate;
  isUpcoming: boolean;
  now: number;
  onClose: () => void;
}

export function ShareWeekDialog({ data, weekId, isUpcoming, now, onClose }: ShareWeekDialogProps) {
  const offer = buildWeekOffer(data, weekId, now);
  const link = createLink(offer);
  const text = link && weekMessage(data.settings.messages, weekId, isUpcoming, offer.maxPerWeek, link);

  return (
    <Dialog title="Woche teilen" onClose={onClose}>
      {offer.freeSlots.length === 0 && <p>In dieser Woche ist kein Termin mehr frei.</p>}
      {offer.freeSlots.length > 0 && !text && (
        <ErrorText text="Der Link wird zu lang. Wähle in den Einstellungen eine größere Terminlänge." />
      )}
      {offer.freeSlots.length > 0 && text && (
        <>
          {offer.phone === '' && (
            <div className="warning">
              <p>
                <strong>Deine Telefonnummer fehlt.</strong> Ohne sie müssen Schüler dich in WhatsApp selbst auswählen.{' '}
                <a href="#/einstellungen">Nummer eintragen</a>
              </p>
            </div>
          )}
          <p>{offer.freeSlots.length} freie Termine. Der Link enthält keine Namen und keine Sperrgründe außer „Prüfung“.</p>
          <p className="message">{text}</p>
          <ShareButtons text={text} onShared={() => void markWeekShared(data, weekId, now).catch(() => undefined)} />
          <p className="muted">
            Tipp: Nutze in WhatsApp eine Broadcast-Liste statt einer Gruppe. So sehen Schüler die Nummern der anderen nicht.
          </p>
          <p className="muted">Ändern sich danach Termine, bleibt der verschickte Link gleich. Teile die Woche dann neu.</p>
        </>
      )}
      <div className="actions">
        <button type="button" onClick={onClose}>Schließen</button>
      </div>
    </Dialog>
  );
}

function createLink(offer: ReturnType<typeof buildWeekOffer>): string | null {
  try {
    return buildLink('w', encodeWeek(offer));
  } catch (error) {
    if (error instanceof LinkTooLongError) return null;
    throw error;
  }
}

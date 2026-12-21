import { decodeCancellation, type Cancellation } from './cancellationLink';
import type { LinkErrorReason } from './codec';
import { decodeRequest, type SlotRequest } from './requestLink';

/** Enough for well over 100 messages. */
export const MAX_PASTE_LENGTH = 100_000;

export type Reply =
  | { kind: 'request'; request: SlotRequest }
  | { kind: 'cancellation'; cancellation: Cancellation }
  /** A link that is not a reply, e.g. the week link itself. */
  | { kind: 'other' }
  | { kind: 'broken'; reason: LinkErrorReason };

/** Finds all reply links in pasted text. The readable text around them is ignored. */
export function parseReplies(text: string): Reply[] {
  const replies: Reply[] = [];
  const seen = new Set<string>();
  /** Adds each request once, and only one cancellation per appointment. */
  const addOnce = (key: string, reply: Reply) => {
    if (seen.has(key)) return;
    seen.add(key);
    replies.push(reply);
  };
  for (const [, kind, payload = ''] of text.slice(0, MAX_PASTE_LENGTH).matchAll(/#([a-z])=([\w-]*)/g)) {
    if (kind === 'r') {
      const result = decodeRequest(payload);
      if (result.ok) addOnce(`r${result.value.id}`, { kind: 'request', request: result.value });
      else replies.push({ kind: 'broken', reason: result.reason });
    } else if (kind === 'c') {
      const result = decodeCancellation(payload);
      if (result.ok) addOnce(`c${result.value.appointmentId}`, { kind: 'cancellation', cancellation: result.value });
      else replies.push({ kind: 'broken', reason: result.reason });
    } else {
      replies.push({ kind: 'other' });
    }
  }
  return replies;
}

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import * as v from 'valibot';
import { MAX_LINK_LENGTH } from '../routing/route';

export const LINK_VERSION = 1;

export type LinkKind = 'w' | 'r' | 't' | 'c';
export type LinkErrorReason = 'broken' | 'unknownVersion';
export type LinkResult<T> = { ok: true; value: T } | { ok: false; reason: LinkErrorReason };

export class LinkTooLongError extends Error {}

/** Address of the app without the part behind "#". */
export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

/** Everything personal goes behind "#", which browsers never send to the server. */
export function buildLink(kind: LinkKind, payload: string, base = appUrl()): string {
  const link = `${base}#${kind}=${payload}`;
  if (link.length > MAX_LINK_LENGTH) throw new LinkTooLongError();
  return link;
}

/** Compact JSON, compressed, Base64URL. */
export function encodePayload(content: object): string {
  const bytes = deflateSync(strToU8(JSON.stringify({ v: LINK_VERSION, ...content })), { level: 9 });
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

const versionSchema = v.object({ v: v.number() });

/** Links can be damaged or forged, so nothing is used before it matches the schema. */
export function decodePayload<Schema extends v.GenericSchema>(
  payload: string,
  schema: Schema,
): LinkResult<v.InferOutput<Schema>> {
  if (payload.length > MAX_LINK_LENGTH) return { ok: false, reason: 'broken' };
  let content: unknown;
  try {
    const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
    content = JSON.parse(strFromU8(inflateSync(Uint8Array.from(binary, (char) => char.charCodeAt(0)))));
  } catch {
    return { ok: false, reason: 'broken' };
  }
  const version = v.safeParse(versionSchema, content);
  if (!version.success) return { ok: false, reason: 'broken' };
  if (version.output.v !== LINK_VERSION) return { ok: false, reason: 'unknownVersion' };
  const result = v.safeParse(schema, content);
  return result.success ? { ok: true, value: result.output } : { ok: false, reason: 'broken' };
}

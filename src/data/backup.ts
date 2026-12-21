import * as v from 'valibot';
import { appDataSchema, type AppData } from './schema';

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
export const BACKUP_REMINDER_DAYS = 7;

const FORMAT = 'terminefs-backup';
// Belongs to version 1 of the format. Changing it requires a new version.
const PBKDF2_ITERATIONS = 600_000;

const base64 = v.pipe(v.string(), v.base64());
const envelopeSchema = v.object({
  format: v.literal(FORMAT),
  version: v.literal(1),
  salt: base64,
  iv: base64,
  data: base64,
});
const contentSchema = v.object({
  createdAt: v.pipe(v.number(), v.integer(), v.minValue(0)),
  data: appDataSchema,
});

export type BackupContent = v.InferOutput<typeof contentSchema>;
export type BackupErrorReason = 'notABackup' | 'wrongPassword' | 'invalidContent';

export class BackupError extends Error {
  constructor(readonly reason: BackupErrorReason) {
    super(reason);
  }
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    material, { name: 'AES-GCM', length: 256 }, false, [usage],
  );
}

export async function encryptBackup(data: AppData, password: string, createdAt: number): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH) throw new RangeError('Password too short');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify({ createdAt, data } satisfies BackupContent));
  const key = await deriveKey(password, salt, 'encrypt');
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return JSON.stringify({
    format: FORMAT, version: 1,
    salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(encrypted)),
  });
}

export async function decryptBackup(text: string, password: string): Promise<BackupContent> {
  const envelope = v.safeParse(envelopeSchema, parseJson(text));
  if (!envelope.success) throw new BackupError('notABackup');
  const { salt, iv, data } = envelope.output;

  let plain: ArrayBuffer;
  try {
    const key = await deriveKey(password, fromBase64(salt), 'decrypt');
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(data));
  } catch {
    throw new BackupError('wrongPassword');
  }
  const content = v.safeParse(contentSchema, parseJson(new TextDecoder().decode(plain)));
  if (!content.success) throw new BackupError('invalidContent');
  return content.output;
}

/** True after 7 days without a backup, but only once there is something to lose. */
export function isBackupDue(data: AppData, now: number): boolean {
  const { lastBackupAt, firstUsedAt } = data.settings;
  const hasData = data.students.length > 0 || data.days.length > 0 || data.blocks.length > 0;
  return hasData && now - (lastBackupAt ?? firstUsedAt) >= BACKUP_REMINDER_DAYS * 24 * 60 * 60 * 1000;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

import * as v from 'valibot';
import { MAX_LINK_LENGTH } from '../routing/route';

const PREFIX = 'terminefs-fahrstunden-planer:';

const roleSchema = v.picklist(['instructor', 'student']);
export type Role = v.InferOutput<typeof roleSchema>;

const payloadSchema = v.pipe(v.string(), v.maxLength(MAX_LINK_LENGTH), v.regex(/^[A-Za-z0-9_-]+$/));
export type StudentLinkKind = 'week' | 'appointments';

function load<Schema extends v.GenericSchema>(key: string, schema: Schema): v.InferOutput<Schema> | null {
  try {
    const result = v.safeParse(schema, localStorage.getItem(PREFIX + key));
    return result.success ? result.output : null;
  } catch {
    return null;
  }
}

function save(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Convenience only. Without storage the app asks again.
  }
}

/** Which area opens when the app is started without a link. Not an access control. */
export const saveRole = (role: Role) => save('role', role);
export const saveStudentLink = (kind: StudentLinkKind, payload: string) => save(`link-${kind}`, payload);
export const loadStudentLink = (kind: StudentLinkKind) => load(`link-${kind}`, payloadSchema);

/** Whoever has opened a student link and never the planner is a student. */
export function loadRole(): Role | null {
  const isStudent = loadStudentLink('week') !== null || loadStudentLink('appointments') !== null;
  return load('role', roleSchema) ?? (isStudent ? 'student' : null);
}

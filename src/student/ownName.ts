import * as v from 'valibot';
import { LIMITS } from '../data/schema';

const KEY = 'terminefs-fahrstunden-planer:own-name';
const nameSchema = v.object({
  firstName: v.pipe(v.string(), v.maxLength(LIMITS.name)),
  lastName: v.pipe(v.string(), v.maxLength(LIMITS.name)),
});
export type OwnName = v.InferOutput<typeof nameSchema>;

/** The student's own name stays in their browser, so they only type it once. */
export function loadOwnName(): OwnName {
  try {
    const result = v.safeParse(nameSchema, JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    if (result.success) return result.output;
  } catch {
    // Storage is blocked or damaged: start with empty fields.
  }
  return { firstName: '', lastName: '' };
}

export function saveOwnName(name: OwnName): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(name));
  } catch {
    // Convenience only. Sending works without it.
  }
}

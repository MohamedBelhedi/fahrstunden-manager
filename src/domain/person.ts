/** Name without surrounding or repeated spaces. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Key for comparing names, ignoring case and spacing. */
export function nameKey(firstName: string, lastName: string): string {
  return cleanName(`${firstName} ${lastName}`).normalize('NFC').toLocaleLowerCase('de-DE');
}

/** Normalises to "+491701234567". Numbers without a country code count as German. */
export function normalizePhone(text: string): string | null {
  const compact = text.replace(/[\s()/.-]/g, '');
  const international = compact.replace(/^00/, '+').replace(/^0/, '+49');
  return /^\+[1-9]\d{6,14}$/.test(international) ? international : null;
}

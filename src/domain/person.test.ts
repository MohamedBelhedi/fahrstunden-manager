import { describe, expect, it } from 'vitest';
import { cleanName, nameKey, normalizePhone } from './person';

describe('names', () => {
  it('ignores case and spacing when comparing', () => {
    expect(nameKey(' Test ', 'von  Beispiel')).toBe(nameKey('TEST', 'Von Beispiel'));
    expect(nameKey('Test', 'Müller')).toBe(nameKey('test', 'Mu\u0308ller'));
    expect(cleanName('  Test   Eins ')).toBe('Test Eins');
  });
});

describe('normalizePhone', () => {
  it.each(['0170 1234567', '+49 170 1234567', '0049170/1234567', '(0170) 123-4567'])('accepts %s', (text) => {
    expect(normalizePhone(text)).toBe('+491701234567');
  });
  it.each(['', '123', '1701234567', '0170 abc', '+0123456789', '+49170123456789012'])('rejects "%s"', (text) => {
    expect(normalizePhone(text)).toBeNull();
  });
});

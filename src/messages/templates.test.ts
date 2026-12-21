import { expect, it } from 'vitest';
import { cancellationMessage, confirmationMessage } from './messages';
import { TEMPLATE_KEYS, templateProblem, TEMPLATES } from './templates';

it('accepts all default texts', () => {
  for (const key of TEMPLATE_KEYS) expect(templateProblem(key, TEMPLATES[key].text), key).toBeNull();
});

it('requires the important placeholders and rejects unknown ones', () => {
  expect(templateProblem('confirmation', 'Termine: {Liste}')).toBe('Es fehlt: {Link}.');
  expect(templateProblem('confirmation', '{Liste} {Link} {Preis}')).toBe('Unbekannt: {Preis}.');
  expect(templateProblem('week', `{Link}${'x'.repeat(500)}`)).toContain('500');
});

it('fills custom texts without replacing inside the values', () => {
  const slots = [{ date: '2026-12-21', start: 480, end: 540 }];
  expect(confirmationMessage({ confirmation: 'Hi! {Link} {Liste} $&' }, slots, '{Liste}')).toBe('Hi! {Liste} Montag, 21.12.2026, 08:00 $&');
});

it('writes the cancellation', () => {
  expect(cancellationMessage('Test Eins', { date: '2026-12-21', start: 480, end: 540 }, true, 'LINK')).toBe(
    'Test Eins sagt ab: Montag, 21.12.2026, 08:00 (kostenpflichtig). LINK',
  );
});

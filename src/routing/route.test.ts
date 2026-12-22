import { describe, expect, it } from 'vitest';
import { INSTRUCTOR_VIEWS, MAX_LINK_LENGTH, parseHash } from './route';

describe('parseHash', () => {
  it.each(['', '#', '#/'])('leaves the start without a link open for "%s"', (hash) => {
    expect(parseHash(hash)).toEqual({ area: 'start' });
  });

  it('opens the choice, the student start page and the week for unknown views', () => {
    expect(parseHash('#/start')).toEqual({ area: 'choice' });
    expect(parseHash('#/meine-termine')).toEqual({ area: 'studentHome' });
    expect(parseHash('#/gibt-es-nicht')).toEqual({ area: 'instructor', view: 'woche' });
  });

  it.each(INSTRUCTOR_VIEWS)('opens the instructor view "%s"', (view) => {
    expect(parseHash(`#/${view}`)).toEqual({ area: 'instructor', view });
  });

  it('opens legal pages', () => {
    expect(parseHash('#/datenschutz')).toEqual({ area: 'legal', page: 'datenschutz' });
    expect(parseHash('#/impressum')).toEqual({ area: 'legal', page: 'impressum' });
  });

  it('recognises all four link types', () => {
    expect(parseHash('#w=aB-_1')).toEqual({ area: 'student', kind: 'week', payload: 'aB-_1' });
    expect(parseHash('#t=abc')).toEqual({ area: 'student', kind: 'appointments', payload: 'abc' });
    expect(parseHash('#r=abc')).toEqual({ area: 'reply', kind: 'request', payload: 'abc' });
    expect(parseHash('#c=abc')).toEqual({ area: 'reply', kind: 'cancellation', payload: 'abc' });
  });

  it.each(['#w=', '#x=abc', '#w', '#irgendwas', '#w=<script>', '#w=a%20b'])(
    'rejects the broken link "%s"',
    (hash) => {
      expect(parseHash(hash)).toEqual({ area: 'invalidLink' });
    },
  );

  it('opens the page for accepting a reply', () => {
    expect(parseHash('#/eintragen=abc')).toEqual({ area: 'accept', kind: 'request', payload: 'abc' });
    expect(parseHash('#/absage=abc')).toEqual({ area: 'accept', kind: 'cancellation', payload: 'abc' });
  });

  it('rejects links that are too long', () => {
    expect(parseHash(`#w=${'a'.repeat(MAX_LINK_LENGTH)}`)).toEqual({ area: 'invalidLink' });
  });
});

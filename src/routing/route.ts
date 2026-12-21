export const INSTRUCTOR_VIEWS = [
  'woche',
  'wuensche',
  'senden',
  'schueler',
  'mehr',
  'absagen',
  'einstellungen',
] as const;
export type InstructorView = (typeof INSTRUCTOR_VIEWS)[number];

export const LEGAL_PAGES = ['datenschutz', 'impressum'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

export type Route =
  | { area: 'instructor'; view: InstructorView }
  | { area: 'legal'; page: LegalPage }
  /** Opened by a student: week link (#w=) or personal appointment link (#t=). */
  | { area: 'student'; kind: 'week' | 'appointments'; payload: string }
  /** Meant for the instructor app: request (#r=) or cancellation (#c=). */
  | { area: 'reply'; kind: 'request' | 'cancellation' }
  | { area: 'invalidLink' };

/** Maximum length of a complete link, see CLAUDE.md section 11. */
export const MAX_LINK_LENGTH = 1500;

const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function parseHash(hash: string): Route {
  const value = hash.replace(/^#/, '');
  if (value === '') return { area: 'instructor', view: 'woche' };

  if (value.startsWith('/')) {
    const path = value.slice(1);
    const page = LEGAL_PAGES.find((name) => name === path);
    if (page) return { area: 'legal', page };
    const view = INSTRUCTOR_VIEWS.find((name) => name === path);
    return { area: 'instructor', view: view ?? 'woche' };
  }

  const payload = value.slice(2);
  if (value.length > MAX_LINK_LENGTH || !BASE64URL.test(payload)) return { area: 'invalidLink' };

  switch (value.slice(0, 2)) {
    case 'w=':
      return { area: 'student', kind: 'week', payload };
    case 't=':
      return { area: 'student', kind: 'appointments', payload };
    case 'r=':
      return { area: 'reply', kind: 'request' };
    case 'c=':
      return { area: 'reply', kind: 'cancellation' };
    default:
      return { area: 'invalidLink' };
  }
}

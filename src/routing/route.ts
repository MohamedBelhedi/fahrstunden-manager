export const INSTRUCTOR_VIEWS = [
  'uebersicht',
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
  /** Started without a link: the remembered role decides. */
  | { area: 'start' }
  | { area: 'choice' }
  | { area: 'studentHome' }
  | { area: 'instructor'; view: InstructorView }
  | { area: 'legal'; page: LegalPage }
  /** Opened by a student: week link (#w=) or personal appointment link (#t=). */
  | { area: 'student'; kind: 'week' | 'appointments'; payload: string }
  /** Meant for the instructor app: request (#r=) or cancellation (#c=). */
  | { area: 'reply'; kind: 'request' | 'cancellation'; payload: string }
  /** The instructor accepts a reply, reached from the reply link or after pasting. */
  | { area: 'accept'; kind: 'request' | 'cancellation'; payload: string }
  | { area: 'invalidLink' };

/** Maximum length of a complete link, see CLAUDE.md section 11. */
export const MAX_LINK_LENGTH = 1500;

const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function parseHash(hash: string): Route {
  const value = hash.replace(/^#/, '');
  if (value === '' || value === '/') return { area: 'start' };
  if (value === '/start') return { area: 'choice' };
  if (value === '/meine-termine') return { area: 'studentHome' };

  const accept = /^\/(eintragen|absage)=([A-Za-z0-9_-]+)$/.exec(value);
  if (accept && value.length <= MAX_LINK_LENGTH) {
    return { area: 'accept', kind: accept[1] === 'absage' ? 'cancellation' : 'request', payload: accept[2]! };
  }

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
      return { area: 'reply', kind: 'request', payload };
    case 'c=':
      return { area: 'reply', kind: 'cancellation', payload };
    default:
      return { area: 'invalidLink' };
  }
}

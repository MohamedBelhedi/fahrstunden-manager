const PATHS = {
  woche: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  wuensche: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5',
  senden: 'M3 11 21 3l-7 18-3-7zM11 14 21 3',
  schueler: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-7 8-7s8 3 8 7',
  mehr: 'M4 7h16M4 12h16M4 17h16',
} as const;

export type NavIconName = keyof typeof PATHS;

export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

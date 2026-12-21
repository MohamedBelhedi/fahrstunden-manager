export const MAX_TEMPLATE_LENGTH = 500;

interface Template {
  label: string;
  text: string;
  /** Placeholders without which the message would be useless. */
  required: readonly string[];
  optional?: readonly string[];
}

/** Texts sent by the instructor. Students' messages are written in their own browser. */
export const TEMPLATES = {
  week: {
    label: 'Woche teilen',
    text: 'Die Termine für {Woche} sind da. Wähle {Wunschtermine}: {Link}',
    required: ['Link'],
    optional: ['Woche', 'Wunschtermine'],
  },
  confirmation: {
    label: 'Bestätigung',
    text: 'Deine festen Termine: {Liste}. Ansehen oder absagen: {Link}',
    required: ['Liste', 'Link'],
  },
  no_slot: {
    label: 'Kein Termin möglich',
    text: 'Deine Wunschtermine sind leider vergeben. Noch frei: {Link}',
    required: ['Link'],
  },
  slot_free: {
    label: 'Termin frei',
    text: 'Ein Termin ist frei: {Datum}, {Uhrzeit}. {Link}',
    required: ['Datum', 'Uhrzeit', 'Link'],
  },
  exam: {
    label: 'Prüfung',
    text: 'Am {Datum} ist Prüfung. Von {von} bis {bis} sind keine Termine möglich.',
    required: ['Datum', 'von', 'bis'],
  },
  changed: {
    label: 'Termin geändert',
    text: 'Dein Termin wurde geändert: vorher {alt}, jetzt {neu}. {Link}',
    required: ['alt', 'neu', 'Link'],
  },
  cancelled_by_instructor: {
    label: 'Termin fällt aus',
    text: 'Dein Termin am {Datum} um {Uhrzeit} fällt aus. Er wird nicht berechnet.',
    required: ['Datum', 'Uhrzeit'],
  },
} as const satisfies Record<string, Template>;

export type TemplateKey = keyof typeof TEMPLATES;
export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];
/** Only texts that differ from the default are stored. */
export type CustomTexts = { [Key in TemplateKey]?: string | undefined };

export const placeholdersOf = (key: TemplateKey): string[] => {
  const template: Template = TEMPLATES[key];
  return [...template.required, ...(template.optional ?? [])];
};

const PLACEHOLDER = /\{([^{}]*)\}/g;

export function templateProblem(key: TemplateKey, text: string): string | null {
  if (text.length > MAX_TEMPLATE_LENGTH) return `Höchstens ${MAX_TEMPLATE_LENGTH} Zeichen.`;
  const used = [...text.matchAll(PLACEHOLDER)].map((match) => match[1]!);
  const missing = TEMPLATES[key].required.filter((name) => !used.includes(name));
  if (missing.length > 0) return `Es fehlt: ${missing.map((name) => `{${name}}`).join(', ')}.`;
  const unknown = used.filter((name) => !placeholdersOf(key).includes(name));
  return unknown.length > 0 ? `Unbekannt: ${unknown.map((name) => `{${name}}`).join(', ')}.` : null;
}

export function fillTemplate(texts: CustomTexts, key: TemplateKey, values: Readonly<Record<string, string>>): string {
  return (texts[key] ?? TEMPLATES[key].text).replace(PLACEHOLDER, (match, name: string) => values[name] ?? match);
}

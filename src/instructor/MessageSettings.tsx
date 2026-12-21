import { useState } from 'react';
import { updateSettings } from '../data/repository';
import { RETENTION_LIMITS, type Settings } from '../data/schema';
import {
  MAX_TEMPLATE_LENGTH, placeholdersOf, TEMPLATE_KEYS, templateProblem, TEMPLATES, type TemplateKey,
} from '../messages/templates';
import { ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';

export function MessageTexts({ settings }: { settings: Settings }) {
  const [texts, setTexts] = useState(
    () => Object.fromEntries(TEMPLATE_KEYS.map((key) => [key, settings.messages[key] ?? TEMPLATES[key].text])) as Record<TemplateKey, string>,
  );
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const isValid = TEMPLATE_KEYS.every((key) => templateProblem(key, texts[key]) === null);
  const change = (key: TemplateKey, text: string) => {
    setSaved(false);
    setTexts({ ...texts, [key]: text });
  };

  return (
    <section className="card" aria-label="Nachrichtentexte">
      <h2>Nachrichtentexte</h2>
      <p className="muted">
        Die Wörter in {'{ }'} füllt die App aus. Wünsche und Absagen schreibt die App im Browser der Schüler, diese Texte sind fest.
      </p>
      <details>
        <summary>Texte ändern</summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!isValid) return;
            const custom = TEMPLATE_KEYS.filter((key) => texts[key] !== TEMPLATES[key].text).map((key) => [key, texts[key]]);
            run(async () => {
              await updateSettings({ messages: Object.fromEntries(custom) });
              setSaved(true);
            });
          }}
        >
          {TEMPLATE_KEYS.map((key) => {
            const problem = templateProblem(key, texts[key]);
            return (
              <div key={key}>
                <label className="field">
                  {TEMPLATES[key].label}
                  <textarea rows={3} maxLength={MAX_TEMPLATE_LENGTH} value={texts[key]} onChange={(event) => change(key, event.target.value)} />
                </label>
                <p className="muted">Möglich: {placeholdersOf(key).map((name) => `{${name}}`).join(', ')}</p>
                <ErrorText text={problem} />
                {texts[key] !== TEMPLATES[key].text && (
                  <button type="button" className="small" onClick={() => change(key, TEMPLATES[key].text)}>
                    Standardtext „{TEMPLATES[key].label}“
                  </button>
                )}
              </div>
            );
          })}
          <ErrorText text={error} />
          <div className="actions">
            <button type="submit" className="primary" disabled={!isValid || busy}>Texte speichern</button>
          </div>
          <p role="status">{saved && 'Gespeichert.'}</p>
        </form>
      </details>
    </section>
  );
}

export function Retention({ settings }: { settings: Settings }) {
  const [text, setText] = useState(String(settings.retentionDays));
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const days = Number(text);
  const isValid = Number.isInteger(days) && days >= RETENTION_LIMITS.min && days <= RETENTION_LIMITS.max;
  return (
    <section className="card" aria-label="Alte Daten löschen">
      <h2>Alte Daten löschen</h2>
      <p className="muted">
        Termine, Wünsche, Sperrzeiten und Nachrichten werden nach dieser Zeit beim Start der App endgültig gelöscht.
        Offene kostenpflichtige Absagen bleiben, bis du sie erledigst. Schüler bleiben gespeichert.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!isValid) return;
          run(async () => {
            await updateSettings({ retentionDays: days });
            setSaved(true);
          });
        }}
      >
        <label className="field">
          Löschen nach Tagen ({RETENTION_LIMITS.min} bis {RETENTION_LIMITS.max})
          <input
            type="number" inputMode="numeric" min={RETENTION_LIMITS.min} max={RETENTION_LIMITS.max} value={text}
            onChange={(event) => { setSaved(false); setText(event.target.value); }}
          />
        </label>
        <ErrorText text={error} />
        <button type="submit" className="primary" disabled={!isValid || busy}>Dauer speichern</button>
        <p role="status">{saved && 'Gespeichert.'}</p>
      </form>
    </section>
  );
}

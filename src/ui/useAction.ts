import { useState } from 'react';
import { PlacementError } from '../data/planning';
import { StalePreviewError } from '../data/steps';
import { problemList } from './problems';

/** Runs an async action once at a time and turns failures into a readable message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    action()
      .catch((reason: unknown) => setError(errorText(reason)))
      .finally(() => setBusy(false));
  }
  return { busy, error, run };
}

function errorText(reason: unknown): string {
  if (reason instanceof PlacementError) return `Das geht nicht: ${problemList(reason.problems)}. Es wurde nichts geändert.`;
  if (reason instanceof StalePreviewError) {
    return 'Die Daten haben sich inzwischen geändert. Prüfe die Anzeige und versuche es noch einmal.';
  }
  return 'Das hat nicht geklappt. Es wurde nichts geändert.';
}

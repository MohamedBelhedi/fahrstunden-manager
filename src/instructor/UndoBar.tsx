import { undoLastStep, useLastStep } from '../data/steps';
import { ErrorText } from '../ui/Dialog';
import { useAction } from '../ui/useAction';

/** Shows the last step and errors of the view it belongs to. */
export function UndoBar({ error: viewError = null }: { error?: string | null }) {
  const lastStep = useLastStep();
  const { busy, error, run } = useAction();
  if (!lastStep && !viewError && !error) return null;
  return (
    <div className="undo-bar">
      <div>
        {lastStep && <p role="status">{lastStep}</p>}
        <ErrorText text={viewError ?? error} />
      </div>
      {lastStep && (
        <button type="button" disabled={busy} onClick={() => run(undoLastStep)}>Rückgängig</button>
      )}
    </div>
  );
}

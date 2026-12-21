import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useAction } from './useAction';

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}

interface ConfirmDialogProps {
  title: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

export function ConfirmDialog({ title, confirmLabel, onConfirm, onClose, children }: ConfirmDialogProps) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      <ErrorText text={error} />
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => run(async () => { await onConfirm(); onClose(); })}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? <p role="alert" className="error"><strong>Achtung:</strong> {text}</p> : null;
}

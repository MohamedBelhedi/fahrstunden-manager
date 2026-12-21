import { useState } from 'react';

interface ShareButtonsProps {
  text: string;
  /** Opens the chat with this number. Without it WhatsApp asks for the recipient. */
  phone?: string;
  onShared?: () => void;
}

export function ShareButtons({ text, phone = '', onShared }: ShareButtonsProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const whatsApp = `https://wa.me/${phone.replace('+', '')}?text=${encodeURIComponent(text)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('copied');
      onShared?.();
    } catch {
      setCopyState('failed');
    }
  }

  async function share() {
    try {
      await navigator.share({ text });
      onShared?.();
    } catch {
      // Closing the share sheet also ends up here. The other buttons remain available.
    }
  }

  return (
    <div className="share">
      <a className="button" href={whatsApp} target="_blank" rel="noopener noreferrer" onClick={onShared}>
        Mit WhatsApp senden
      </a>
      {'share' in navigator && (
        <button type="button" onClick={() => void share()}>Andere App wählen</button>
      )}
      <button type="button" onClick={() => void copy()}>Text kopieren</button>
      <p role="status">
        {copyState === 'copied' && 'Text kopiert.'}
        {copyState === 'failed' && 'Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn selbst:'}
      </p>
      {copyState === 'failed' && <textarea readOnly rows={5} value={text} aria-label="Nachricht" />}
    </div>
  );
}

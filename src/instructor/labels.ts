import type { StoredBlock } from '../data/schema';

export const blockLabel = (block: Pick<StoredBlock, 'type' | 'note'>) =>
  block.type === 'exam' ? 'Prüfung' : block.note || 'Nicht verfügbar';

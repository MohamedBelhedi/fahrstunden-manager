import { useSyncExternalStore } from 'react';
import { DEFAULT_WORK_SETTINGS, type DayPlan } from '../domain/schedule';
import { getDb, notifyDataChanged, onDataChanged, SETTINGS_KEY, STORES } from './db';
import { reconcileOutbox } from './outbox';
import {
  DEFAULT_RETENTION_DAYS, type AppData, type OutboxMessage, type Settings, type StoredAppointment, type StoredBlock,
  type StoredRequest, type Student,
} from './schema';

interface Entities {
  days: DayPlan;
  blocks: StoredBlock;
  students: Student;
  requests: StoredRequest;
  appointments: StoredAppointment;
  outbox: OutboxMessage;
}

/** Stores a value or, with null, removes the entry. */
export type Write = {
  [Name in keyof Entities]: { store: Name; key: string; value: Entities[Name] | null };
}[keyof Entities];

interface Step {
  label: string;
  changes: { before: Write; after: Write }[];
}

const MAX_STEPS = 20;
// Kept in memory only, so deleted student data never survives in a history.
let steps: readonly Step[] = [];

// A change in another tab can contradict the remembered steps.
onDataChanged((isForeign) => {
  if (isForeign) steps = [];
});

/** Call before notifyDataChanged() after changes that cannot be undone. */
export function clearSteps(): void {
  steps = [];
}

/** Description of the step that "undo" would revert. */
export function useLastStep(): string | null {
  return useSyncExternalStore(onDataChanged, () => steps.at(-1)?.label ?? null);
}

/** The data changed after the preview was shown or the step was made. */
export class StalePreviewError extends Error {}

export function defaultSettings(): Settings {
  return {
    work: DEFAULT_WORK_SETTINGS,
    maxPerWeek: 3,
    phone: '',
    messages: {},
    retentionDays: DEFAULT_RETENTION_DAYS,
    firstUsedAt: Date.now(),
    lastBackupAt: null,
    installHintDismissed: false,
  };
}

async function openTransaction() {
  return (await getDb()).transaction(STORES, 'readwrite');
}
type Transaction = Awaited<ReturnType<typeof openTransaction>>;

async function readAll(tx: Transaction): Promise<AppData> {
  let settings = await tx.objectStore('settings').get(SETTINGS_KEY);
  if (!settings) {
    settings = defaultSettings();
    await tx.objectStore('settings').put(settings, SETTINGS_KEY);
  }
  const [days, blocks, students, requests, appointments, outbox] = await Promise.all([
    tx.objectStore('days').getAll(),
    tx.objectStore('blocks').getAll(),
    tx.objectStore('students').getAll(),
    tx.objectStore('requests').getAll(),
    tx.objectStore('appointments').getAll(),
    tx.objectStore('outbox').getAll(),
  ]);
  return { settings, days, blocks, students, requests, appointments, outbox };
}

export async function loadAll(): Promise<AppData> {
  const tx = await openTransaction();
  const data = await readAll(tx);
  await tx.done;
  return data;
}

function currentValue(data: AppData, { store, key }: Write): Write['value'] {
  if (store === 'days') return data.days.find((day) => day.date === key) ?? null;
  return data[store].find((entry) => entry.id === key) ?? null;
}

/** Reads, decides and writes in one transaction. If `decide` throws, nothing changes. */
async function transact(decide: (data: AppData) => Write[]): Promise<{ before: Write; after: Write }[]> {
  const tx = await openTransaction();
  try {
    const data = await readAll(tx);
    const changes = decide(data).map((after) => ({
      before: { ...after, value: currentValue(data, after) } as Write,
      after,
    }));
    for (const { after } of changes) {
      const store = tx.objectStore(after.store);
      // The Write type already ties each value to its store.
      if (after.value) await store.put(after.value as never);
      else await store.delete(after.key);
    }
    await tx.done;
    return changes;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already aborted by the failed request.
    }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

/** The data as it will be after the writes. */
export function withWrites(data: AppData, writes: readonly Write[]): AppData {
  const next: AppData = { ...data };
  for (const { store, key, value } of writes) {
    const keyOf = (entry: object) => ('id' in entry ? entry.id : 'date' in entry ? entry.date : undefined);
    const kept = (next[store] as object[]).filter((entry) => keyOf(entry) !== key);
    // The Write type already ties each value to its store.
    next[store] = (value ? [...kept, value] : kept) as never;
  }
  return next;
}

/** Adds the changes of the outbox that follow from the step. Each entry is written once. */
function withOutbox(data: AppData, writes: readonly Write[]): Write[] {
  if (writes.length === 0) return [];
  const all = [...writes, ...reconcileOutbox(withWrites(data, writes), Date.now())];
  return [...new Map(all.map((write) => [`${write.store}/${write.key}`, write])).values()];
}

/** Changes that are no step of the instructor, such as tidying up. */
export async function runSilently(decide: (data: AppData) => Write[]): Promise<void> {
  const changes = await transact(decide);
  if (changes.length > 0) notifyDataChanged();
}

/** Runs a change of the plan and remembers it for undo. */
export async function runStep(label: string, decide: (data: AppData) => Write[]): Promise<void> {
  const changes = await transact((data) => withOutbox(data, decide(data)));
  if (changes.length === 0) return;
  steps = [...steps, { label, changes }].slice(-MAX_STEPS);
  notifyDataChanged();
}

export async function undoLastStep(): Promise<void> {
  const step = steps.at(-1);
  if (!step) return;
  try {
    await transact((data) => {
      const isUnchanged = step.changes.every(
        ({ after }) => JSON.stringify(currentValue(data, after)) === JSON.stringify(after.value),
      );
      if (!isUnchanged) throw new StalePreviewError();
      return step.changes.map(({ before }) => before);
    });
    steps = steps.filter((other) => other !== step);
  } catch (error) {
    if (error instanceof StalePreviewError) steps = [];
    throw error;
  } finally {
    notifyDataChanged();
  }
}

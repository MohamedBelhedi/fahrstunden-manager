import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { DayPlan } from '../domain/schedule';
import { DEFAULT_RETENTION_DAYS, type OutboxMessage, type Settings, type StoredAppointment, type StoredBlock, type StoredRequest, type Student } from './schema';

// All projects below <name>.github.io share one storage, so the name must be unique.
export const DB_NAME = 'terminefs-fahrstunden-planer';
export const SETTINGS_KEY = 'main';

export interface PlannerDb extends DBSchema {
  settings: { key: string; value: Settings };
  days: { key: string; value: DayPlan };
  blocks: { key: string; value: StoredBlock };
  students: { key: string; value: Student };
  requests: { key: string; value: StoredRequest };
  appointments: { key: string; value: StoredAppointment };
  outbox: { key: string; value: OutboxMessage };
}

export const STORES = ['settings', 'days', 'blocks', 'students', 'requests', 'appointments', 'outbox'] as const;

let connection: Promise<IDBPDatabase<PlannerDb>> | null = null;

export function getDb(): Promise<IDBPDatabase<PlannerDb>> {
  connection ??= openDB<PlannerDb>(DB_NAME, 2, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion === 1) return addNewFields(tx);
      db.createObjectStore('settings');
      db.createObjectStore('days', { keyPath: 'date' });
      for (const store of ['blocks', 'students', 'requests', 'appointments', 'outbox'] as const) {
        db.createObjectStore(store, { keyPath: 'id' });
      }
    },
    blocking() {
      // A newer version of the app wants to upgrade in another tab.
      void connection?.then((db) => db.close());
      connection = null;
    },
    terminated() {
      connection = null;
    },
  }).catch((error: unknown) => {
    connection = null;
    throw error;
  });
  return connection;
}

type ChangeListener = (isForeign: boolean) => void;
type UpgradeTransaction = IDBPTransaction<PlannerDb, StoreNames<PlannerDb>[], 'versionchange'>;

/** Version 2 added fields for messages, cancellations and the retention period. */
async function addNewFields(tx: UpgradeTransaction): Promise<void> {
  const settings = await tx.objectStore('settings').get(SETTINGS_KEY);
  if (settings) {
    await tx.objectStore('settings').put({ ...settings, messages: {}, retentionDays: DEFAULT_RETENTION_DAYS }, SETTINGS_KEY);
  }
  for (const appointment of await tx.objectStore('appointments').getAll()) {
    // Nothing could be sent before, so a move was never announced either.
    await tx.objectStore('appointments').put({
      ...appointment, movedByInstructor: false, announced: null, cancelledAt: null, isSettled: false,
    });
  }
  for (const message of await tx.objectStore('outbox').getAll()) {
    await tx.objectStore('outbox').put({ ...message, weekId: null, appointmentId: null, slot: null });
  }
}

const listeners = new Set<ChangeListener>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB_NAME);
channel?.addEventListener('message', () => listeners.forEach((listener) => listener(true)));

/** The listener learns whether the change was made in another tab. */
export function onDataChanged(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Informs this tab and all other open tabs. */
export function notifyDataChanged(): void {
  listeners.forEach((listener) => listener(false));
  channel?.postMessage('changed');
}

import { useEffect, useState } from 'react';
import { onDataChanged } from './db';
import { loadAll } from './steps';
import type { AppData } from './schema';

export type AppDataState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; data: AppData };

/** All data of the instructor, reloaded after every change in any tab. */
export function useAppData(): AppDataState {
  const [state, setState] = useState<AppDataState>({ status: 'loading' });
  useEffect(() => {
    let latest = 0;
    let active = true;
    const load = () => {
      const run = ++latest;
      loadAll().then(
        (data) => active && run === latest && setState({ status: 'ready', data }),
        () => active && run === latest && setState({ status: 'failed' }),
      );
    };
    load();
    const unsubscribe = onDataChanged(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return state;
}

import { useEffect, useState } from 'react';
import { loadIndex, type MapSummary } from './data';

export type Async<T> = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: T };

/** Run a promise-returning loader whenever deps change; ignores stale results. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): Async<T> {
  const [state, setState] = useState<Async<T>>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    load().then(
      (data) => live && setState({ status: 'ready', data }),
      (err: unknown) => live && setState({ status: 'error', error: err instanceof Error ? err.message : String(err) }),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** localStorage-backed state for per-viewer preferences. Falls back to memory. */
export function useStoredState<T extends string>(key: string, initial: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key) as T | null;
      return stored && allowed.includes(stored) ? stored : initial;
    } catch {
      return initial;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try { localStorage.setItem(key, v); } catch { /* storage unavailable */ }
  };
  return [value, set];
}

/** The map list from index.json; null while loading. */
export function useMaps(): MapSummary[] | null {
  const index = useAsync(loadIndex, []);
  if (index.status === 'error') return [];
  return index.status === 'ready' ? index.data.maps : null;
}

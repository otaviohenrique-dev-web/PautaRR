import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { errorMessage } from './api';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', notify);
      return () => mql.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Abaixo desta largura, tabelas viram fichas (celular, tablet, zoom de 200%). */
export const COMPACT_QUERY = '(max-width: 1179px)';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Pauta RR (demonstração)`;
  }, [title]);
}

export interface Resource<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (updater: (current: T | null) => T | null) => void;
}

/** Carrega dados ao montar (e quando `key` muda), ignorando respostas antigas. */
export function useResource<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>): Resource<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(key !== null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const requestId = useRef(0);

  const run = useCallback(async () => {
    if (key === null) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current(controller.signal);
      if (id === requestId.current) setDataState(result);
    } catch (e) {
      if (id === requestId.current && !(e instanceof DOMException && e.name === 'AbortError')) {
        setError(errorMessage(e));
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    setDataState(null);
    void run();
    return () => {
      requestId.current++;
    };
  }, [run]);

  const setData = useCallback((updater: (current: T | null) => T | null) => setDataState(updater), []);
  return { data, error, loading, reload: run, setData };
}

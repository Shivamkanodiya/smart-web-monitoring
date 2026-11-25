import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useFetch  –  Generic data-fetching hook.
 *
 * @param {Function} fetchFn  – async function that returns data (must be stable or memoised)
 * @param {any[]}    deps     – re-fetch when these change (like useEffect deps)
 */
export function useFetch(fetchFn, deps = []) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  // Keep a stable ref so refetch can always call the latest version
  const fnRef = useRef(fetchFn);
  useEffect(() => { fnRef.current = fetchFn; }, [fetchFn]);

  const fetch_ = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      setData(result);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { fetch_(); }, [fetch_]);

  return { data, loading, error, refetch: fetch_ };
}

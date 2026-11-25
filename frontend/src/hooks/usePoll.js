import { useEffect } from 'react';

/**
 * usePoll  –  Calls `refetch` every `intervalMs` milliseconds.
 *
 * @param {Function} refetch      – stable callback (from useFetch)
 * @param {number}   intervalMs   – default 60 000 ms
 * @param {boolean}  enabled      – pause polling when false
 */
export function usePoll(refetch, intervalMs = 60_000, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(refetch, intervalMs);
    return () => clearInterval(id);
  }, [refetch, intervalMs, enabled]);
}

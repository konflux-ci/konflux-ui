import pLimit from 'p-limit';

// Shared across hook instances. Reserve log capacity so slow discovery cannot
// prevent already discovered results from appearing.
const limits = { lookup: pLimit(2), log: pLimit(4) };

/**
 * Schedules Conforma discovery or log work across all consumers. Cancelled queued
 * work never starts; active work receives the query's signal. HTTP deadlines are
 * enforced by commonFetch, including response-body reads.
 */
export const queueConformaRequest = <T>(
  kind: keyof typeof limits,
  signal: AbortSignal,
  request: (signal: AbortSignal) => Promise<T>,
): Promise<T> =>
  limits[kind](async () => {
    if (signal.aborted) throw signal.reason ?? new DOMException('Request aborted', 'AbortError');
    let onAbort: () => void;
    const cancelled = new Promise<never>((_, reject) => {
      onAbort = () => reject(signal.reason ?? new DOMException('Request aborted', 'AbortError'));
      signal.addEventListener('abort', onAbort, { once: true });
    });
    try {
      return await Promise.race([request(signal), cancelled]);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  });

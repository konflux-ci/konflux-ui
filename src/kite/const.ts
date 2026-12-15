export const PLUGIN_KITE = 'plugins/kite';
export const STALE_TIME = 1000 * 60; // 1 minute

/** Max wait for a single Kite health-check or API request before aborting. */
export const KITE_FETCH_TIMEOUT_MS = 10_000;

/** How long to cache `isKiteServiceEnabled` before re-running the health check. */
export const KITE_CONDITION_TTL_MS = 30_000;

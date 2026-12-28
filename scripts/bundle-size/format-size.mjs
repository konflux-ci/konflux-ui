/** Gzip sizes use decimal units (1000 B = 1 kB), matching size-limit. */

export const DEFAULT_MAX_BYTES = 2048;

/** @param {number} size */
export function formatBytes(size) {
  const units = ['B', 'kB', 'MB', 'GB'];
  const sign = size < 0 ? '-' : '';
  let value = Math.abs(size);
  let unitIndex = 0;
  while (value >= 1000 && unitIndex < units.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }
  const rounded = unitIndex === 0 ? String(Math.round(value)) : `${Math.round(value * 100) / 100}`;
  return `${sign}${rounded} ${units[unitIndex]}`;
}

/** @param {number} maxBytes */
export function formatMaxGrowth(maxBytes) {
  if (maxBytes === DEFAULT_MAX_BYTES) return '2 kB';
  return formatBytes(maxBytes);
}

/** @param {number} deltaBytes */
export function formatSignedDelta(deltaBytes) {
  const sign = deltaBytes >= 0 ? '+' : '';
  return `${sign}${formatBytes(deltaBytes)}`;
}

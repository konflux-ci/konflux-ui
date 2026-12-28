/**
 * Up to this many namespaces, the release monitor fetches releases from all of them.
 * Above it, it fetches only the namespaces in the namespace filter. If none are
 * preselected, it selects the last-used namespace, or the first one if there is none.
 */
export const NAMESPACE_THRESHOLD = 10;

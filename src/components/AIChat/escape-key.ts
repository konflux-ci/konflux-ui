/**
 * Capture phase so rename/delete modals are still in the DOM when we decide whether
 * Escape belongs to the modal. PatternFly closes those modals on bubble.
 *
 * `enableOnFormTags: ['INPUT']` lets Escape close the history drawer while its
 * SearchInput is focused. Composer is a TEXTAREA, so Escape still does not hide
 * the floating chat while typing there.
 */
export const AI_CHAT_ESCAPE_HOTKEY_OPTIONS = {
  useKey: true,
  enableOnFormTags: ['INPUT'],
  eventListenerOptions: { capture: true },
} as const;

/**
 * Whether Escape should be left for an open PatternFly modal (rename/delete).
 * Matches `.pf-v6-c-modal-box` only so the history drawer `role="dialog"` is ignored.
 *
 * @returns `true` when a PatternFly modal box is present in the document.
 */
export const hasOpenModalDialog = (): boolean =>
  Boolean(document.querySelector('.pf-v6-c-modal-box'));

/**
 * Whether Escape should be left for an open conversation options menu.
 * Uses the semantic `role="menu"` PatternFly Dropdown exposes while open.
 *
 * @returns `true` when an open menu is present in the document.
 */
export const hasOpenMenu = (): boolean => Boolean(document.querySelector('[role="menu"]'));

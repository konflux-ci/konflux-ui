/**
 * Capture phase so rename/delete modals are still in the DOM when we decide whether
 * Escape belongs to the modal. PatternFly closes those modals on bubble.
 */
export const AI_CHAT_ESCAPE_LISTENER_OPTIONS: AddEventListenerOptions = { capture: true };

/**
 * Whether Escape should be left for an open PatternFly modal (rename/delete).
 * Matches `.pf-v6-c-modal-box` only so the history drawer `role="dialog"` is ignored.
 *
 * @returns `true` when a PatternFly modal box is present in the document.
 */
export const hasOpenModalDialog = (): boolean =>
  Boolean(document.querySelector('.pf-v6-c-modal-box'));

/**
 * Narrows a window keydown event to an Escape press that has not already been handled.
 *
 * @param event - Window `keydown` event from `useEventListener`.
 * @returns `true` when `event` is Escape and `defaultPrevented` is false.
 */
export const isUnhandledEscapeKey = (event: Event): event is KeyboardEvent => {
  const keyboardEvent = event as KeyboardEvent;
  return keyboardEvent.key === 'Escape' && !keyboardEvent.defaultPrevented;
};

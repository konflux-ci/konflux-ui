import * as React from 'react';

/**
 * Scrolls a ref target into view whenever `dependency` changes.
 *
 * @param dependency - Value that triggers scrolling when it changes.
 * @param enabledRef - When provided and `current` is false, skips scrolling (e.g. user scrolled up).
 */
export const useScrollToBottom = (
  dependency: unknown,
  enabledRef?: React.RefObject<boolean | null>,
): React.RefObject<HTMLDivElement | null> => {
  const scrollToBottomRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (enabledRef && !enabledRef.current) {
      return;
    }
    scrollToBottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [dependency, enabledRef]);

  return scrollToBottomRef;
};

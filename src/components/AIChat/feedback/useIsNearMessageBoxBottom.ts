import * as React from 'react';

/** Matches PatternFly MessageBox `SCROLL_EDGE_DELTA`. */
const NEAR_BOTTOM_DELTA = 100;

/** Avoid resetting idle on every scroll frame while reading. */
const SCROLL_ACTIVITY_THROTTLE_MS = 400;

const isElementNearBottom = (element: HTMLElement): boolean => {
  const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
  return distanceFromBottom <= NEAR_BOTTOM_DELTA;
};

/**
 * Tracks whether the chat message list is scrolled near the bottom of MessageBox.
 * Uses scroll metrics (same approach as PatternFly). Optional `onScrollActivity` fires on
 * throttled user scroll so idle feedback resets while the answer is being read.
 *
 * @param sentinelRef - Element anchored after the latest message (used to find MessageBox).
 * @param observeKey - Re-resolves the scroll container when list content changes.
 * @param isActive - When false (chat closed), skips listening and reports near bottom.
 * @param onScrollActivity - Invoked on MessageBox scroll (reading / navigating history).
 * @returns `true` when near the bottom, or when inactive / container missing.
 */
export const useIsNearMessageBoxBottom = (
  sentinelRef: React.RefObject<HTMLElement | null>,
  observeKey: unknown,
  isActive = true,
  onScrollActivity?: () => void,
): boolean => {
  const [isNearBottom, setIsNearBottom] = React.useState(true);
  const onScrollActivityRef = React.useRef(onScrollActivity);
  onScrollActivityRef.current = onScrollActivity;

  React.useEffect(() => {
    if (!isActive) {
      setIsNearBottom(true);
      return undefined;
    }

    const root = sentinelRef.current?.closest('.pf-chatbot__messagebox');
    if (!(root instanceof HTMLElement)) {
      setIsNearBottom(true);
      return undefined;
    }

    let lastActivityAt = 0;

    const update = () => {
      setIsNearBottom(isElementNearBottom(root));
      const now = Date.now();
      if (now - lastActivityAt >= SCROLL_ACTIVITY_THROTTLE_MS) {
        lastActivityAt = now;
        onScrollActivityRef.current?.();
      }
    };

    setIsNearBottom(isElementNearBottom(root));
    root.addEventListener('scroll', update, { passive: true });
    return () => {
      root.removeEventListener('scroll', update);
    };
  }, [isActive, observeKey, sentinelRef]);

  return isNearBottom;
};

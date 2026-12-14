import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';

/** Maps thumbs-up to the high end of the shared 1–5 analytics rating scale. */
export const THUMBS_UP_RATING = 5;

/** Maps thumbs-down to the low end of the shared 1–5 analytics rating scale. */
export const THUMBS_DOWN_RATING = 1;

/**
 * PatternFly Message `actions` for thumbs up/down on a completed assistant answer.
 * Clicking the active thumb clears the rating (`persistActionSelection` toggle).
 *
 * @param rating - Current rating for this message, or `null` when unset.
 * @param onToggle - Called with the thumbs rating, or `null` when clearing.
 * @returns Message actions object, or `undefined` when no rating UI should render.
 */
export const buildThumbsMessageActions = (
  rating: number | null,
  onToggle: (rating: number | null) => void,
): MessageProps['actions'] => ({
  positive: {
    'aria-label': 'Good response',
    isClicked: rating === THUMBS_UP_RATING,
    onClick: () => onToggle(rating === THUMBS_UP_RATING ? null : THUMBS_UP_RATING),
  },
  negative: {
    'aria-label': 'Bad response',
    isClicked: rating === THUMBS_DOWN_RATING,
    onClick: () => onToggle(rating === THUMBS_DOWN_RATING ? null : THUMBS_DOWN_RATING),
  },
});

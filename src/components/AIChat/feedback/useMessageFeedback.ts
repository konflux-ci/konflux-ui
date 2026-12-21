import * as React from 'react';
import { useActiveConversation } from '@redhat-cloud-services/ai-react-state';
import { TrackEvents } from '~/analytics/gen/analytics-types';
import { useTrackAnalyticsEvent } from '~/analytics/hooks';
import {
  buildMessageFeedbackAnalytics,
  type MessageFeedbackControl,
} from '~/components/AIChat/feedback/message-feedback';
import { useNamespace } from '~/shared/providers/Namespace';

export type SetMessageRatingOptions = {
  reason?: string;
};

/**
 * Local per-message ratings for completed assistant answers, with analytics on set/clear.
 *
 * @param control - Which UI control is submitting (`thumbs`).
 * @returns Current ratings by message id and setters that track analytics.
 */
export const useMessageFeedback = (
  control: MessageFeedbackControl,
): {
  ratings: Readonly<Record<string, number>>;
  setMessageRating: (
    messageId: string,
    rating: number | null,
    options?: SetMessageRatingOptions,
  ) => void;
  toggleMessageRating: (messageId: string, rating: number) => void;
} => {
  const [ratings, setRatings] = React.useState<Record<string, number>>({});
  const trackEvent = useTrackAnalyticsEvent();
  const conversation = useActiveConversation();
  const workspace = useNamespace();

  const setMessageRating = React.useCallback(
    (messageId: string, rating: number | null) => {
      setRatings((prev) => {
        const previous = prev[messageId];
        const unchanged = rating === null ? previous === undefined : previous === rating;
        if (unchanged) {
          return prev;
        }
        if (rating === null) {
          const next = { ...prev };
          delete next[messageId];
          return next;
        }
        return { ...prev, [messageId]: rating };
      });
    },
    [],
  );

  const setMessageRatingAndTrack = React.useCallback(
    (messageId: string, rating: number | null, options?: SetMessageRatingOptions) => {
      const previous = ratings[messageId];
      const unchanged =
        rating === null
          ? previous === undefined
          : previous === rating && !options?.reason?.trim();
      if (unchanged) {
        return;
      }

      setMessageRating(messageId, rating);
      trackEvent(
        TrackEvents.feedback_submitted_event,
        buildMessageFeedbackAnalytics({
          control,
          messageId,
          conversationId: conversation?.id ?? null,
          workspace: workspace || undefined,
          rating,
          reason: options?.reason,
        }),
      );
    },
    [control, conversation?.id, ratings, setMessageRating, trackEvent, workspace],
  );

  const toggleMessageRating = React.useCallback(
    (messageId: string, rating: number) => {
      setMessageRatingAndTrack(messageId, ratings[messageId] === rating ? null : rating);
    },
    [ratings, setMessageRatingAndTrack],
  );

  return { ratings, setMessageRating: setMessageRatingAndTrack, toggleMessageRating };
};

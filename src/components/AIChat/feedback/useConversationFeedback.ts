import * as React from 'react';
import { useActiveConversation } from '@redhat-cloud-services/ai-react-state';
import { TrackEvents } from '~/analytics/gen/analytics-types';
import { useTrackAnalyticsEvent } from '~/analytics/hooks';
import {
  buildMessageFeedbackAnalytics,
  type MessageFeedbackControl,
} from '~/components/AIChat/feedback/message-feedback';
import { useNamespace } from '~/shared/providers/Namespace';

export type SetConversationRatingOptions = {
  reason?: string;
};

/**
 * Single whole-chat rating for the active conversation, with analytics on set/clear.
 *
 * @param control - Which UI control is submitting (`thumbs`).
 * @returns Current conversation rating and a setter that tracks analytics.
 */
export const useConversationFeedback = (
  control: MessageFeedbackControl,
): {
  rating: number | null;
  setConversationRating: (rating: number | null, options?: SetConversationRatingOptions) => void;
} => {
  const [ratingByConversation, setRatingByConversation] = React.useState<Record<string, number>>(
    {},
  );
  const trackEvent = useTrackAnalyticsEvent();
  const conversation = useActiveConversation();
  const workspace = useNamespace();
  const conversationKey = conversation?.id ?? '__draft__';
  const rating = ratingByConversation[conversationKey] ?? null;

  const setConversationRating = React.useCallback(
    (nextRating: number | null, options?: SetConversationRatingOptions) => {
      const previous = ratingByConversation[conversationKey];
      const unchanged =
        nextRating === null
          ? previous === undefined
          : previous === nextRating && !options?.reason?.trim();
      if (unchanged) {
        return;
      }

      setRatingByConversation((prev) => {
        if (nextRating === null) {
          if (!(conversationKey in prev)) {
            return prev;
          }
          const next = { ...prev };
          delete next[conversationKey];
          return next;
        }
        return { ...prev, [conversationKey]: nextRating };
      });

      trackEvent(
        TrackEvents.feedback_submitted_event,
        buildMessageFeedbackAnalytics({
          control,
          scope: 'conversation',
          conversationId: conversation?.id ?? null,
          workspace: workspace || undefined,
          rating: nextRating,
          reason: options?.reason,
        }),
      );
    },
    [control, conversation?.id, conversationKey, ratingByConversation, trackEvent, workspace],
  );

  return { rating, setConversationRating };
};

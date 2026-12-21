import * as React from 'react';
import Message, { type MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import { AIChatFeedbackThanks } from '~/components/AIChat/feedback/AIChatFeedbackThanks';
import {
  CHAT_FEEDBACK_PROMPT,
  DOWNVOTE_REASON_PLACEHOLDER,
  DOWNVOTE_REASON_TITLE,
} from '~/components/AIChat/feedback/downvote-reason';
import {
  buildThumbsMessageActions,
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';
import { LIGHTSPEED_ASSISTANT_NAME } from '~/lightspeed/const';

type FeedbackPhase = 'idle' | 'form' | 'complete';

type UserFeedbackFormProps = NonNullable<MessageProps['userFeedbackForm']> & {
  title?: string;
};

type AIChatConversationFeedbackProps = {
  rating: number | null;
  onRate: (rating: number | null, options?: { reason?: string }) => void;
};

/**
 * Whole-chat thumbs prompt rendered once after the conversation messages.
 */
export const AIChatConversationFeedback: React.FC<AIChatConversationFeedbackProps> = ({
  rating,
  onRate,
}) => {
  const [phase, setPhase] = React.useState<FeedbackPhase>('idle');

  const clearPhase = React.useCallback(() => setPhase('idle'), []);

  const handleThumbToggle = (next: number | null) => {
    if (next === THUMBS_UP_RATING) {
      onRate(next);
      setPhase('complete');
      return;
    }
    if (next === THUMBS_DOWN_RATING) {
      setPhase('form');
      return;
    }
    onRate(null);
    clearPhase();
  };

  const actionRating = phase === 'form' ? THUMBS_DOWN_RATING : rating;

  const userFeedbackForm: UserFeedbackFormProps | undefined =
    phase === 'form'
      ? {
          title: DOWNVOTE_REASON_TITLE,
          hasTextArea: true,
          textAreaPlaceholder: DOWNVOTE_REASON_PLACEHOLDER,
          onSubmit: (_selectedResponse, additionalFeedback) => {
            onRate(THUMBS_DOWN_RATING, { reason: additionalFeedback });
            setPhase('complete');
          },
          onClose: clearPhase,
        }
      : undefined;

  return (
    <div data-test="ai-chat-conversation-feedback">
      <Message
        role="bot"
        name={LIGHTSPEED_ASSISTANT_NAME}
        content={CHAT_FEEDBACK_PROMPT}
        actions={buildThumbsMessageActions(actionRating, handleThumbToggle)}
        persistActionSelection
        useFilledIconsOnClick
        userFeedbackForm={userFeedbackForm}
        extraContent={
          phase === 'complete'
            ? {
                endContent: <AIChatFeedbackThanks onDismiss={clearPhase} />,
              }
            : undefined
        }
      />
    </div>
  );
};

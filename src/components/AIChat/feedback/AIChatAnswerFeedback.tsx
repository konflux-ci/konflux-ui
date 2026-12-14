import * as React from 'react';
import Message from '@patternfly/chatbot/dist/dynamic/Message';
import { Button, Flex, FlexItem } from '@patternfly/react-core';
import { TimesIcon } from '@patternfly/react-icons/dist/esm/icons/times-icon';
import { AIChatMessageStarRating } from '~/components/AIChat/feedback/AIChatMessageStarRating';
import {
  ANSWER_FEEDBACK_THANKS,
  ANSWER_FEEDBACK_TITLE,
  type AnswerFeedbackPhase,
} from '~/components/AIChat/feedback/answer-feedback';
import { LIGHTSPEED_ASSISTANT_NAME } from '~/lightspeed/const';

type AIChatAnswerFeedbackProps = {
  phase: Extract<AnswerFeedbackPhase, 'form' | 'complete'>;
  rating: number | null;
  onRate: (rating: number) => void;
  onDismiss: () => void;
};

/**
 * Renders answer feedback as a follow-up bot message so the prompt reads as the assistant asking.
 */
export const AIChatAnswerFeedback: React.FC<AIChatAnswerFeedbackProps> = ({
  phase,
  rating,
  onRate,
  onDismiss,
}) => {
  if (phase === 'complete') {
    return (
      <div data-test="ai-chat-answer-feedback-thanks">
        <Message
          role="bot"
          name={LIGHTSPEED_ASSISTANT_NAME}
          content={ANSWER_FEEDBACK_THANKS}
        />
      </div>
    );
  }

  return (
    <div className="ai-chat__answer-feedback" data-test="ai-chat-answer-feedback">
      <Message
        role="bot"
        name={LIGHTSPEED_ASSISTANT_NAME}
        content={ANSWER_FEEDBACK_TITLE}
        extraContent={{
          afterMainContent: (
            <Flex
              className="ai-chat__answer-feedback-controls"
              alignItems={{ default: 'alignItemsCenter' }}
              spaceItems={{ default: 'spaceItemsMd' }}
              flexWrap={{ default: 'wrap' }}
            >
              <FlexItem>
                <AIChatMessageStarRating value={rating} onChange={onRate} />
              </FlexItem>
              <FlexItem>
                <Button
                  variant="plain"
                  aria-label="Dismiss feedback"
                  data-test="ai-chat-answer-feedback-dismiss"
                  onClick={onDismiss}
                  icon={<TimesIcon />}
                />
              </FlexItem>
            </Flex>
          ),
        }}
      />
    </div>
  );
};

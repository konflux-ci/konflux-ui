import * as React from 'react';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotContent from '@patternfly/chatbot/dist/dynamic/ChatbotContent';
import ChatbotWelcomePrompt from '@patternfly/chatbot/dist/dynamic/ChatbotWelcomePrompt';
import Message from '@patternfly/chatbot/dist/dynamic/Message';
import MessageBox from '@patternfly/chatbot/dist/dynamic/MessageBox';
import { useInProgress, useMessages } from '@redhat-cloud-services/ai-react-state';
import { useChatMessageRehypePlugins } from '~/components/AIChat/chatMessagePlugins';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_WELCOME_DESCRIPTION,
  KONFLUX_AI_WELCOME_TITLE,
} from '~/components/AIChat/const';
import { AIChatAnswerFeedback } from '~/components/AIChat/feedback/AIChatAnswerFeedback';
import { useAnswerFeedbackPromptContext } from '~/components/AIChat/feedback/AnswerFeedbackPromptContext';
import { useFeedbackActivity } from '~/components/AIChat/feedback/feedback-activity';
import { useIsNearMessageBoxBottom } from '~/components/AIChat/feedback/useIsNearMessageBoxBottom';
import { stateMessagesToMessageProps } from '~/components/AIChat/message-utils';
import { useScrollToBottom } from '~/shared/hooks/useScrollToBottom';

type AIChatMessageListProps = {
  isInitializing: boolean;
  isChatVisible?: boolean;
  onNearBottomChange?: (isNearBottom: boolean) => void;
  chatError?: string;
};

/**
 * Renders chat messages, welcome prompt, error alert, and auto-scrolls on updates.
 * Reads message/init/send state from AI providers — no props from the dock.
 */
export const AIChatMessageList: React.FC<AIChatMessageListProps> = ({
  isInitializing,
  isChatVisible = true,
  onNearBottomChange,
  chatError,
}) => {
  const stateMessages = useMessages();
  const isInProgress = useInProgress();
  const feedback = useAnswerFeedbackPromptContext();

  const messages = React.useMemo(
    () => stateMessagesToMessageProps(stateMessages, isInProgress),
    [isInProgress, stateMessages],
  );

  const announcement = React.useMemo(() => {
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) {
      return undefined;
    }
    if (lastMessage.isLoading) {
      return `${lastMessage.name} is responding.`;
    }
    return `Message from ${lastMessage.name}: ${lastMessage.content}`;
  }, [messages]);

  const rehypePlugins = useChatMessageRehypePlugins();
  const { bumpActivity } = useFeedbackActivity();
  // Stable key so scroll-tracking re-renders (isNearBottom) do not retrigger auto-scroll.
  const scrollDependency = React.useMemo(() => {
    const lastMessage = messages[messages.length - 1];
    return `${messages.length}:${lastMessage?.id ?? ''}:${lastMessage?.content ?? ''}:${String(isInProgress)}`;
  }, [isInProgress, messages]);
  const isNearBottomRef = React.useRef(true);
  const scrollToBottomRef = useScrollToBottom(scrollDependency, isNearBottomRef);
  // Re-bind scroll tracking once messages + markdown plugins have mounted the sentinel.
  const nearBottomObserveKey = rehypePlugins ? messages.length : -1;
  const isNearBottom = useIsNearMessageBoxBottom(
    scrollToBottomRef,
    nearBottomObserveKey,
    isChatVisible,
    bumpActivity,
  );
  isNearBottomRef.current = isNearBottom;

  React.useEffect(() => {
    onNearBottomChange?.(isNearBottom);
  }, [isNearBottom, onNearBottomChange]);

  React.useEffect(() => {
    if (
      !isNearBottomRef.current ||
      (feedback.phase !== 'form' && feedback.phase !== 'complete')
    ) {
      return;
    }
    scrollToBottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [feedback.phase, scrollToBottomRef]);

  return (
    <ChatbotContent>
      {chatError ? (
        <ChatbotAlert variant="danger" title={KONFLUX_AI_ERROR_TITLE} isInline>
          {chatError}
        </ChatbotAlert>
      ) : null}
      <MessageBox announcement={announcement}>
        {messages.length === 0 && !isInitializing ? (
          <ChatbotWelcomePrompt
            title={KONFLUX_AI_WELCOME_TITLE}
            description={KONFLUX_AI_WELCOME_DESCRIPTION}
          />
        ) : null}
        {rehypePlugins
          ? messages.map((message, index) => {
              const messageId = message.id;
              const feedbackPhase =
                feedback.messageId === messageId &&
                (feedback.phase === 'form' || feedback.phase === 'complete')
                  ? feedback.phase
                  : null;

              return (
                <React.Fragment key={`${message.role}-${messageId}`}>
                  <Message {...message} additionalRehypePlugins={rehypePlugins} />
                  {feedbackPhase ? (
                    <AIChatAnswerFeedback
                      phase={feedbackPhase}
                      rating={feedback.pendingRating}
                      onRate={feedback.submitRating}
                      onDismiss={feedback.onCloseForm}
                    />
                  ) : null}
                  {index === messages.length - 1 ? <div ref={scrollToBottomRef} /> : null}
                </React.Fragment>
              );
            })
          : null}
      </MessageBox>
    </ChatbotContent>
  );
};

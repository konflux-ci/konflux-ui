import * as React from 'react';
import { useInProgress, useMessages } from '@redhat-cloud-services/ai-react-state';
import { useAnswerFeedbackPrompt } from '~/components/AIChat/feedback/useAnswerFeedbackPrompt';
import { stateMessagesToMessageProps } from '~/components/AIChat/message-utils';

type AnswerFeedbackPromptValue = ReturnType<typeof useAnswerFeedbackPrompt>;

const AnswerFeedbackPromptContext = React.createContext<AnswerFeedbackPromptValue | null>(null);

type AnswerFeedbackPromptProviderProps = {
  isChatVisible: boolean;
  /** Scroll position while open; ignored while the chat is closed. */
  isNearBottom: boolean;
  onRequestOpenChat: () => void;
  children: React.ReactNode;
};

/**
 * Keeps the idle feedback timer mounted even when PatternFly Chatbot unmounts
 * its children while `isVisible` is false.
 */
export const AnswerFeedbackPromptProvider: React.FC<AnswerFeedbackPromptProviderProps> = ({
  isChatVisible,
  isNearBottom,
  onRequestOpenChat,
  children,
}) => {
  const stateMessages = useMessages();
  const isInProgress = useInProgress();
  const messages = React.useMemo(
    () => stateMessagesToMessageProps(stateMessages, isInProgress),
    [isInProgress, stateMessages],
  );
  // Closed chat must not pause for scroll position — the message list is unmounted.
  const effectiveNearBottom = isChatVisible ? isNearBottom : true;
  const feedback = useAnswerFeedbackPrompt(messages, isInProgress, effectiveNearBottom, {
    isChatVisible,
    onRequestOpenChat,
  });

  return (
    <AnswerFeedbackPromptContext.Provider value={feedback}>
      {children}
    </AnswerFeedbackPromptContext.Provider>
  );
};

/**
 * @returns Shared answer-feedback prompt state from {@link AnswerFeedbackPromptProvider}.
 */
export const useAnswerFeedbackPromptContext = (): AnswerFeedbackPromptValue => {
  const value = React.useContext(AnswerFeedbackPromptContext);
  if (!value) {
    throw new Error('useAnswerFeedbackPromptContext requires AnswerFeedbackPromptProvider');
  }
  return value;
};

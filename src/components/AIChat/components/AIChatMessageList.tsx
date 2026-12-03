import * as React from 'react';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotContent from '@patternfly/chatbot/dist/dynamic/ChatbotContent';
import ChatbotWelcomePrompt from '@patternfly/chatbot/dist/dynamic/ChatbotWelcomePrompt';
import Message from '@patternfly/chatbot/dist/dynamic/Message';
import MessageBox from '@patternfly/chatbot/dist/dynamic/MessageBox';
import { useActiveConversation, useInProgress, useMessages } from '@redhat-cloud-services/ai-react-state';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import { useChatMessageRehypePlugins } from '~/components/AIChat/chatMessagePlugins';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_WELCOME_DESCRIPTION,
  KONFLUX_AI_WELCOME_TITLE,
} from '~/components/AIChat/const';
import { stateMessagesToMessageProps } from '~/components/AIChat/message-utils';
import { useScrollToBottom } from '~/shared/hooks/useScrollToBottom';

type AIChatMessageListProps = {
  isInitializing: boolean;
  chatError?: string;
};

/**
 * Renders chat messages, welcome prompt, error alert, and auto-scrolls on updates.
 */
export const AIChatMessageList: React.FC<AIChatMessageListProps> = ({
  isInitializing,
  chatError,
}) => {
  const stateMessages = useMessages();
  const isInProgress = useInProgress();
  const activeConversation = useActiveConversation();
  const { unverifiedConversationId } = useAIChatRuntime();

  const suppressUnverifiedThread =
    Boolean(unverifiedConversationId) &&
    activeConversation?.id === unverifiedConversationId;

  const messages = React.useMemo(
    () =>
      suppressUnverifiedThread
        ? []
        : stateMessagesToMessageProps(stateMessages, isInProgress),
    [isInProgress, stateMessages, suppressUnverifiedThread],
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

  const scrollToBottomRef = useScrollToBottom(messages);
  const rehypePlugins = useChatMessageRehypePlugins();
  const showWelcome = messages.length === 0 && !isInitializing && !suppressUnverifiedThread;

  return (
    <ChatbotContent>
      {chatError ? (
        <ChatbotAlert variant="danger" title={KONFLUX_AI_ERROR_TITLE} isInline>
          {chatError}
        </ChatbotAlert>
      ) : null}
      <MessageBox announcement={announcement}>
        {showWelcome ? (
          <ChatbotWelcomePrompt
            title={KONFLUX_AI_WELCOME_TITLE}
            description={KONFLUX_AI_WELCOME_DESCRIPTION}
          />
        ) : null}
        {rehypePlugins
          ? messages.map((message, index) => (
              <React.Fragment key={`${message.role}-${message.id}`}>
                <Message {...message} additionalRehypePlugins={rehypePlugins} />
                {index === messages.length - 1 ? <div ref={scrollToBottomRef} /> : null}
              </React.Fragment>
            ))
          : null}
      </MessageBox>
    </ChatbotContent>
  );
};

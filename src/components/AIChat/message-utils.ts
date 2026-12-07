import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import type { Message } from '@redhat-cloud-services/ai-client-state';
import { LIGHTSPEED_ASSISTANT_NAME } from '~/lightspeed/const';

export const stateMessagesToMessageProps = (
  messages: Message[],
  isInProgress: boolean,
  assistantName: string = LIGHTSPEED_ASSISTANT_NAME,
): MessageProps[] =>
  messages.map((message, index) => {
    const isUser = message.role === 'user';
    const isLastMessage = index === messages.length - 1;
    const isLoading =
      !isUser && isInProgress && isLastMessage && message.answer.trim().length === 0;

    return {
      id: message.id,
      role: isUser ? 'user' : 'bot',
      alignment: isUser ? 'end' : 'start',
      content: message.answer,
      name: isUser ? 'You' : assistantName,
      timestamp: message.date.toLocaleString(),
      ...(isLoading ? { isLoading: true } : {}),
    };
  });

import * as React from 'react';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotContent from '@patternfly/chatbot/dist/dynamic/ChatbotContent';
import ChatbotWelcomePrompt from '@patternfly/chatbot/dist/dynamic/ChatbotWelcomePrompt';
import Message, { type MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import MessageBox from '@patternfly/chatbot/dist/dynamic/MessageBox';
import { useInProgress, useMessages } from '@redhat-cloud-services/ai-react-state';
import { useChatMessageRehypePlugins } from '~/components/AIChat/chatMessagePlugins';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_WELCOME_DESCRIPTION,
  KONFLUX_AI_WELCOME_TITLE,
} from '~/components/AIChat/const';
import { AIChatFeedbackThanks } from '~/components/AIChat/feedback/AIChatFeedbackThanks';
import {
  DOWNVOTE_REASON_PLACEHOLDER,
  DOWNVOTE_REASON_TITLE,
} from '~/components/AIChat/feedback/downvote-reason';
import { canShowMessageFeedback } from '~/components/AIChat/feedback/message-feedback';
import {
  buildThumbsMessageActions,
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';
import { useMessageFeedback } from '~/components/AIChat/feedback/useMessageFeedback';
import { stateMessagesToMessageProps } from '~/components/AIChat/message-utils';
import { useScrollToBottom } from '~/shared/hooks/useScrollToBottom';

type AIChatMessageListProps = {
  isInitializing: boolean;
  chatError?: string;
};

type MessageFeedbackPhase = 'form' | 'complete';

type UserFeedbackFormProps = NonNullable<MessageProps['userFeedbackForm']> & {
  title?: string;
};

/**
 * Renders chat messages, welcome prompt, error alert, and auto-scrolls on updates.
 * Reads message/init/send state from AI providers — no props from the dock.
 */
export const AIChatMessageList: React.FC<AIChatMessageListProps> = ({
  isInitializing,
  chatError,
}) => {
  const stateMessages = useMessages();
  const isInProgress = useInProgress();
  const { ratings, setMessageRating } = useMessageFeedback('thumbs');
  const [feedbackPhaseByMessage, setFeedbackPhaseByMessage] = React.useState<
    Record<string, MessageFeedbackPhase>
  >({});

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

  const scrollToBottomRef = useScrollToBottom(messages);
  const rehypePlugins = useChatMessageRehypePlugins();

  const clearFeedbackPhase = React.useCallback((messageId: string) => {
    setFeedbackPhaseByMessage((prev) => {
      if (!(messageId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  const setFeedbackPhase = React.useCallback((messageId: string, phase: MessageFeedbackPhase) => {
    setFeedbackPhaseByMessage((prev) =>
      prev[messageId] === phase ? prev : { ...prev, [messageId]: phase },
    );
  }, []);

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
              const showFeedback = Boolean(messageId) && canShowMessageFeedback(message);
              const phase = messageId ? feedbackPhaseByMessage[messageId] : undefined;
              const rating = messageId ? (ratings[messageId] ?? null) : null;
              const actionRating = phase === 'form' ? THUMBS_DOWN_RATING : rating;

              const handleThumbToggle = (next: number | null) => {
                if (!messageId) {
                  return;
                }
                if (next === THUMBS_UP_RATING) {
                  setMessageRating(messageId, next);
                  setFeedbackPhase(messageId, 'complete');
                  return;
                }
                if (next === THUMBS_DOWN_RATING) {
                  setFeedbackPhase(messageId, 'form');
                  return;
                }
                setMessageRating(messageId, null);
                clearFeedbackPhase(messageId);
              };

              const userFeedbackForm: UserFeedbackFormProps | undefined =
                showFeedback && messageId && phase === 'form'
                  ? {
                      title: DOWNVOTE_REASON_TITLE,
                      hasTextArea: true,
                      textAreaPlaceholder: DOWNVOTE_REASON_PLACEHOLDER,
                      onSubmit: (_selectedResponse, additionalFeedback) => {
                        setMessageRating(messageId, THUMBS_DOWN_RATING, {
                          reason: additionalFeedback,
                        });
                        setFeedbackPhase(messageId, 'complete');
                      },
                      onClose: () => clearFeedbackPhase(messageId),
                    }
                  : undefined;

              return (
                <React.Fragment key={`${message.role}-${messageId}`}>
                  <Message
                    {...message}
                    additionalRehypePlugins={rehypePlugins}
                    actions={
                      showFeedback && messageId
                        ? buildThumbsMessageActions(actionRating, handleThumbToggle)
                        : undefined
                    }
                    persistActionSelection
                    useFilledIconsOnClick
                    userFeedbackForm={userFeedbackForm}
                    extraContent={
                      showFeedback && messageId && phase === 'complete'
                        ? {
                            endContent: (
                              <AIChatFeedbackThanks
                                onDismiss={() => clearFeedbackPhase(messageId)}
                              />
                            ),
                          }
                        : undefined
                    }
                  />
                  {index === messages.length - 1 ? <div ref={scrollToBottomRef} /> : null}
                </React.Fragment>
              );
            })
          : null}
      </MessageBox>
    </ChatbotContent>
  );
};

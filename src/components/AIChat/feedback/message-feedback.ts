import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';

export type MessageFeedbackControl = 'thumbs';

export type MessageFeedbackScope = 'message' | 'conversation';

export type MessageFeedbackContext = {
  source: 'ai_chat';
  control: MessageFeedbackControl;
  scope: MessageFeedbackScope;
  conversationId: string | null;
  messageId?: string;
  workspace?: string;
  action: 'set' | 'clear';
  reason?: string;
};

/**
 * Whether a rendered PatternFly message is a completed assistant answer.
 *
 * @param message - PatternFly message props from `stateMessagesToMessageProps`.
 * @returns `true` when the message is a completed assistant answer.
 */
export const canShowMessageFeedback = (message: MessageProps): boolean =>
  message.role === 'bot' && !message.isLoading && Boolean(message.content?.trim());

/**
 * Whether the conversation may show whole-chat feedback controls.
 *
 * @param messages - PatternFly messages currently rendered in the list.
 * @returns `true` when at least one completed assistant answer exists.
 */
export const canShowConversationFeedback = (messages: MessageProps[]): boolean =>
  messages.some(canShowMessageFeedback);

/**
 * Builds `feedback_submitted` properties for an AI chat rating.
 * Conversation / message / workspace ids (and optional downvote reason) are packed
 * into `feedback` as JSON so analytics can attribute ratings without schema changes.
 *
 * @returns Properties for `TrackEvents.feedback_submitted_event`.
 */
export const buildMessageFeedbackAnalytics = (params: {
  control: MessageFeedbackControl;
  scope: MessageFeedbackScope;
  conversationId: string | null;
  messageId?: string;
  workspace?: string;
  rating: number | null;
  reason?: string;
}): { rating: number; feedback: string } => {
  const action: MessageFeedbackContext['action'] = params.rating === null ? 'clear' : 'set';
  const trimmedReason = params.reason?.trim();
  const context: MessageFeedbackContext = {
    source: 'ai_chat',
    control: params.control,
    scope: params.scope,
    conversationId: params.conversationId,
    ...(params.scope === 'message' && params.messageId ? { messageId: params.messageId } : {}),
    ...(params.workspace ? { workspace: params.workspace } : {}),
    action,
    ...(action === 'set' && trimmedReason ? { reason: trimmedReason } : {}),
  };

  return {
    rating: params.rating ?? 0,
    feedback: JSON.stringify(context),
  };
};

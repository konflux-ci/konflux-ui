import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';

export type MessageFeedbackControl = 'thumbs';

export type MessageFeedbackContext = {
  source: 'ai_chat';
  control: MessageFeedbackControl;
  conversationId: string | null;
  messageId: string;
  workspace?: string;
  action: 'set' | 'clear';
  reason?: string;
};

/**
 * Whether a rendered PatternFly message may show answer feedback controls.
 * User messages and in-progress / empty assistant streams are excluded.
 *
 * @param message - PatternFly message props from `stateMessagesToMessageProps`.
 * @returns `true` when the message is a completed assistant answer.
 */
export const canShowMessageFeedback = (message: MessageProps): boolean =>
  message.role === 'bot' && !message.isLoading && Boolean(message.content?.trim());

/**
 * Builds `feedback_submitted` properties for an AI chat answer rating.
 * Conversation / message / workspace ids (and optional downvote reason) are packed
 * into `feedback` as JSON so analytics can attribute ratings without schema changes.
 *
 * @param params.control - UI control variant (`thumbs`).
 * @param params.messageId - Assistant message id being rated.
 * @param params.conversationId - Active conversation id, when known.
 * @param params.workspace - Current namespace / workspace, when known.
 * @param params.rating - 1 (thumbs down) or 5 (thumbs up); `null` clears.
 * @param params.reason - Optional free-text reason for a thumbs-down rating.
 * @returns Properties for `TrackEvents.feedback_submitted_event`.
 */
export const buildMessageFeedbackAnalytics = (params: {
  control: MessageFeedbackControl;
  messageId: string;
  conversationId: string | null;
  workspace?: string;
  rating: number | null;
  reason?: string;
}): { rating: number; feedback: string } => {
  const action: MessageFeedbackContext['action'] = params.rating === null ? 'clear' : 'set';
  const trimmedReason = params.reason?.trim();
  const context: MessageFeedbackContext = {
    source: 'ai_chat',
    control: params.control,
    conversationId: params.conversationId,
    messageId: params.messageId,
    ...(params.workspace ? { workspace: params.workspace } : {}),
    action,
    ...(action === 'set' && trimmedReason ? { reason: trimmedReason } : {}),
  };

  return {
    rating: params.rating ?? 0,
    feedback: JSON.stringify(context),
  };
};

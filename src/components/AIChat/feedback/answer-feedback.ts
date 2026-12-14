import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import { canShowMessageFeedback } from '~/components/AIChat/feedback/message-feedback';

/** Idle time after the last composer/answer activity before feedback appears. */
export const ANSWER_FEEDBACK_IDLE_MS = 8_000;

/** How long the inline thank-you message stays visible after a rating. */
export const ANSWER_FEEDBACK_THANKS_MS = 2_500;

export const ANSWER_FEEDBACK_TITLE = 'How satisfied are you with this answer?';

export const ANSWER_FEEDBACK_THANKS = 'Thanks for your feedback';

export type AnswerFeedbackPhase = 'idle' | 'form' | 'complete';

/**
 * Finds the newest completed assistant message that may receive a feedback prompt.
 *
 * @param messages - PatternFly message props currently rendered in the list.
 * @returns That message's id, or `null` when none qualify.
 */
export const getLatestFeedbackCandidateId = (messages: MessageProps[]): string | null => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.id && canShowMessageFeedback(message)) {
      return message.id;
    }
  }
  return null;
};

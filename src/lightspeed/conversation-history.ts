import {
  TEMP_CONVERSATION_ID,
  type ConversationDetails,
} from '@redhat-cloud-services/lightspeed-client';

export type ConversationRecord = {
  id: string;
  lastMessageAt: string;
  createdAt: string;
  topicSummary?: string;
};

const hasUsableHistoryFields = (
  conversation: ConversationDetails,
): conversation is ConversationDetails & {
  conversation_id: string;
  last_message_at: string;
} =>
  Boolean(conversation.conversation_id && conversation.last_message_at) &&
  conversation.conversation_id !== TEMP_CONVERSATION_ID;

/**
 * Normalize Lightspeed conversation list entries for history UI.
 *
 * @returns Records with usable ids and last-message timestamps, newest-ready
 * for sorting. Skips temporary placeholders and entries missing required fields.
 * Falls back to last-message time when creation time is absent.
 */
export const normalizeConversationDetails = (
  conversations: ConversationDetails[],
): ConversationRecord[] =>
  conversations
    .filter(hasUsableHistoryFields)
    .map(
      ({
        conversation_id: id,
        created_at: createdAt,
        last_message_at: lastMessageAt,
        topic_summary: topicSummary,
      }) => ({
        id,
        lastMessageAt,
        createdAt: createdAt ?? lastMessageAt,
        ...(topicSummary?.trim() ? { topicSummary: topicSummary.trim() } : {}),
      }),
    );

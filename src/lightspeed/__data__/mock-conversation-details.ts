import type { ConversationDetails } from '@redhat-cloud-services/lightspeed-client';

type WireConversationInput = {
  id: string;
  createdAt?: string | null;
  lastMessageAt?: string | null;
  topicSummary?: string | null;
};

/** Build Lightspeed wire payloads without camelCase lint noise in tests. */
export const wireConversationDetails = ({
  id,
  createdAt = '2026-01-01T00:00:00.000Z',
  lastMessageAt = '2026-01-01T00:00:00.000Z',
  topicSummary = null,
}: WireConversationInput): ConversationDetails =>
  ({
    ['conversation_id']: id,
    ['created_at']: createdAt,
    ['last_message_at']: lastMessageAt,
    ['topic_summary']: topicSummary,
    ['message_count']: 1,
    ['last_used_model']: null,
    ['last_used_provider']: null,
  }) as ConversationDetails;

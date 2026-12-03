import {
  TEMP_CONVERSATION_ID as LIGHTSPEED_TEMP_CONVERSATION_ID,
  type ConversationDetails,
  type LightspeedClient,
} from '@redhat-cloud-services/lightspeed-client';

/** Unexported placeholder in `@redhat-cloud-services/ai-client-state` state-manager. */
export const STATE_TEMP_CONVERSATION_ID = '__temp_conversation__';

export type ConversationRecord = {
  id: string;
  lastMessageAt: string;
  createdAt: string;
  topicSummary?: string;
};

export type ConversationDetailOutcome =
  | { kind: 'success'; empty: boolean }
  | { kind: 'failure'; error: unknown };

export const isTemporaryConversationId = (conversationId?: string | null): boolean =>
  !conversationId ||
  conversationId === STATE_TEMP_CONVERSATION_ID ||
  conversationId === LIGHTSPEED_TEMP_CONVERSATION_ID;

const hasUsableHistoryFields = (
  conversation: ConversationDetails,
): conversation is ConversationDetails & {
  conversation_id: string;
  last_message_at: string;
} =>
  Boolean(conversation.conversation_id && conversation.last_message_at) &&
  !isTemporaryConversationId(conversation.conversation_id);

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
  conversations.filter(hasUsableHistoryFields).map(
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

type SelectionObservation = {
  conversationId: string;
  outcome?: ConversationDetailOutcome;
};

let activeSelection: SelectionObservation | null = null;

export const beginConversationSelectionObservation = (conversationId: string): void => {
  activeSelection = { conversationId };
};

export const takeConversationSelectionOutcome = (
  conversationId: string,
): ConversationDetailOutcome | undefined => {
  if (!activeSelection || activeSelection.conversationId !== conversationId) {
    return undefined;
  }
  const { outcome } = activeSelection;
  activeSelection = null;
  return outcome;
};

export const clearConversationSelectionObservation = (): void => {
  activeSelection = null;
};

const recordSelectionOutcome = (conversationId: string, outcome: ConversationDetailOutcome) => {
  if (!activeSelection || activeSelection.conversationId !== conversationId) {
    return;
  }
  // Keep the first observed outcome for this selection lifetime.
  if (!activeSelection.outcome) {
    activeSelection.outcome = outcome;
  }
};

/** Observe detail reads before Lightspeed/SDK layers suppress failures. */
export const installConversationSelectionObserver = (client: LightspeedClient): LightspeedClient => {
  const originalGetConversation = client.getConversation.bind(client);

  client.getConversation = async (conversationId, options) => {
    try {
      const response = await originalGetConversation(conversationId, options);
      recordSelectionOutcome(conversationId, {
        kind: 'success',
        empty: !response.chat_history?.length,
      });
      return response;
    } catch (error) {
      recordSelectionOutcome(conversationId, { kind: 'failure', error });
      throw error;
    }
  };

  return client;
};

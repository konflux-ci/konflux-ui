import {
  createClientStateManager,
  type StateManager,
} from '@redhat-cloud-services/ai-client-state';
import {
  TEMP_CONVERSATION_ID,
  type LightSpeedCoreAdditionalProperties,
  type LightspeedClient,
} from '@redhat-cloud-services/lightspeed-client';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';

/**
 * State-manager contract extended by Konflux chat.
 */
export type KonfluxStateManager = StateManager<
  LightSpeedCoreAdditionalProperties,
  LightspeedClient
> & {
  deleteConversation: (conversationId: string) => Promise<void>;
};

/**
 * Creates the RedHat state manager and adds Lightspeed deletion support.
 */
export const createKonfluxStateManager = (client: LightspeedClient): KonfluxStateManager => {
  const manager = createClientStateManager<LightSpeedCoreAdditionalProperties, LightspeedClient>(
    client,
  );

  const baseSendMessage = manager.sendMessage;
  const deletingConversationIds = new Set<string>();

  const sendMessage: KonfluxStateManager['sendMessage'] = (message, options) => {
    const conversationId = manager.getActiveConversationId();
    if (conversationId && deletingConversationIds.has(conversationId)) {
      return Promise.reject(new Error(KONFLUX_AI_HISTORY_BUSY));
    }

    return baseSendMessage(message, options);
  };

  const deleteConversation = async (conversationId: string): Promise<void> => {
    deletingConversationIds.add(conversationId);

    try {
      await client.deleteConversation(conversationId);

      const state = manager.getState();
      const wasActive = state.activeConversationId === conversationId;

      delete state.conversations[conversationId];

      if (wasActive) {
        state.activeConversationId = TEMP_CONVERSATION_ID;
        state.conversations[TEMP_CONVERSATION_ID] = {
          id: TEMP_CONVERSATION_ID,
          title: 'New conversation',
          messages: [],
          locked: false,
          createdAt: new Date(),
        };
      }

      manager.notifyAll();
    } finally {
      deletingConversationIds.delete(conversationId);
    }
  };

  return Object.assign(manager, { deleteConversation, sendMessage });
};

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';
import type { KonfluxStateManager } from '~/components/AIChat/state-manager';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { CONVERSATION_HISTORY_QUERY_KEY } from './useConversationList';

/**
 * Deletes a conversation and validates the active session before the request.
 *
 * @returns Command that updates the history list optimistically through the RedHat state manager.
 */
export const useDeleteConversation = () => {
  const queryClient = useQueryClient();
  const { getState } = React.useContext(AIStateContext);
  const stateManager = getState() as KonfluxStateManager;

  return React.useCallback(
    async (id: string) => {
      const state = stateManager.getState();
      if (state.activeConversationId === id && state.messageInProgress) {
        throw new Error(KONFLUX_AI_HISTORY_BUSY);
      }

      const previousRecords =
        queryClient.getQueryData<ConversationRecord[]>(CONVERSATION_HISTORY_QUERY_KEY) ?? [];
      queryClient.setQueryData<ConversationRecord[]>(CONVERSATION_HISTORY_QUERY_KEY, (records) =>
        records?.filter((record) => record.id !== id),
      );

      try {
        await stateManager.deleteConversation(id);
      } catch (error) {
        queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [...previousRecords]);
        throw error;
      }
    },
    [queryClient, stateManager],
  );
};

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';
import type { KonfluxStateManager } from '~/components/AIChat/state-manager';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { CONVERSATION_HISTORY_QUERY_KEY } from './useConversationList';

const pendingDeletes = new Map<string, Promise<void>>();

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
      const pendingDelete = pendingDeletes.get(id);
      if (pendingDelete) {
        return pendingDelete;
      }

      const deleteRecord = (async () => {
        const state = stateManager.getState();
        if (state.activeConversationId === id && state.messageInProgress) {
          throw new Error(KONFLUX_AI_HISTORY_BUSY);
        }

        await queryClient.cancelQueries({ queryKey: CONVERSATION_HISTORY_QUERY_KEY });

        const currentRecords = queryClient.getQueryData<ConversationRecord[]>(
          CONVERSATION_HISTORY_QUERY_KEY,
        );
        const rollbackIndex = currentRecords?.findIndex((record) => record.id === id) ?? -1;
        const rollbackRecord = rollbackIndex >= 0 ? currentRecords?.[rollbackIndex] : undefined;

        const removeDeletedRecord = () =>
          queryClient.setQueryData<ConversationRecord[]>(
            CONVERSATION_HISTORY_QUERY_KEY,
            (records) => records?.filter((record) => record.id !== id),
          );
        removeDeletedRecord();

        try {
          await stateManager.deleteConversation(id);
          removeDeletedRecord();
        } catch (error) {
          queryClient.setQueryData<ConversationRecord[]>(
            CONVERSATION_HISTORY_QUERY_KEY,
            (records) => {
              if (!rollbackRecord) {
                return records;
              }

              const restored = records ?? [];
              if (restored.some((record) => record.id === id)) {
                return restored;
              }

              restored.splice(Math.min(rollbackIndex, restored.length), 0, rollbackRecord);
              return restored;
            },
          );
          throw error;
        }
      })().finally(() => {
        if (pendingDeletes.get(id) === deleteRecord) {
          pendingDeletes.delete(id);
        }
      });

      pendingDeletes.set(id, deleteRecord);
      return deleteRecord;
    },
    [queryClient, stateManager],
  );
};

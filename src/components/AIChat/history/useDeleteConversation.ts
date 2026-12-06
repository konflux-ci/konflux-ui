import * as React from 'react';
import {
  AIStateContext,
  useClient,
  useCreateNewConversation,
} from '@redhat-cloud-services/ai-react-state';
import type { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';
import { logger } from '~/monitoring/logger';

type UseDeleteConversationOptions = {
  tryAcquireNavigation: () => boolean;
  releaseNavigation: () => void;
};

export const useDeleteConversation = ({
  tryAcquireNavigation,
  releaseNavigation,
}: UseDeleteConversationOptions) => {
  const client = useClient<LightspeedClient>();
  const createNewConversation = useCreateNewConversation();
  const { getState } = React.useContext(AIStateContext);
  const [deletedConversationId, setDeletedConversationId] = React.useState<string>();

  const recoverAfterDelete = React.useCallback(
    async (id: string) => {
      if (getState().getActiveConversationId() !== id) return;
      try {
        await createNewConversation(true);
      } catch (error) {
        setDeletedConversationId(id);
        logger.error(
          'Failed to start a draft after deleting the active conversation',
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    },
    [createNewConversation, getState],
  );

  const deleteConversation = React.useCallback(
    async (id: string) => {
      if (!tryAcquireNavigation()) {
        throw new Error(KONFLUX_AI_HISTORY_BUSY);
      }
      try {
        await client.deleteConversation(id);
        await recoverAfterDelete(id);
      } finally {
        releaseNavigation();
      }
    },
    [client, recoverAfterDelete, releaseNavigation, tryAcquireNavigation],
  );

  return { deleteConversation, deletedConversationId };
};

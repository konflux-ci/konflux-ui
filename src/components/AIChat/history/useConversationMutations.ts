import * as React from 'react';
import type { Conversation } from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { useClient } from '@redhat-cloud-services/ai-react-state';
import type { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { createAIChatDeleteConversationModal } from '~/components/AIChat/components/AIChatDeleteConversationModal';
import { createAIChatRenameConversationModal } from '~/components/AIChat/components/AIChatRenameConversationModal';
import { withConversationMenuActions } from '~/components/AIChat/history/conversation-menu-actions';
import { useModalLauncher } from '~/components/modal/ModalProvider';
import { updateListedConversationTopicSummary } from '~/lightspeed/lightspeedClient';

type UseConversationMutationsArgs = {
  activeConversationId: string | null;
  refreshConversations: () => Promise<void>;
  startNewChat: () => Promise<{ ok: boolean }>;
};

/**
 * Opens rename/delete modals and refreshes the history list after mutations.
 *
 * Kept separate from list loading and select/new-chat so modal failures stay local
 * and do not clear list or selection feedback.
 *
 * @param args.activeConversationId - Active thread id used to start a new chat after deleting it.
 * @param args.refreshConversations - Reloads history rows after a successful mutation.
 * @param args.startNewChat - Navigation command used when the deleted row was active.
 * @returns `attachMenuActions` to decorate visible history rows with rename/delete menus.
 */
export const useConversationMutations = ({
  activeConversationId,
  refreshConversations,
  startNewChat,
}: UseConversationMutationsArgs) => {
  const client = useClient<LightspeedClient>();
  const showModal = useModalLauncher();

  const requestDeleteConversation = React.useCallback(
    (conversationId: string, currentName: string) => {
      showModal(
        createAIChatDeleteConversationModal({
          conversationId,
          currentName,
          onDelete: async () => {
            await client.deleteConversation(conversationId);
            if (activeConversationId === conversationId) {
              await startNewChat();
            }
            await refreshConversations();
          },
        }),
      );
    },
    [activeConversationId, client, refreshConversations, showModal, startNewChat],
  );

  const requestRenameConversation = React.useCallback(
    (conversationId: string, currentName: string) => {
      showModal(
        createAIChatRenameConversationModal({
          conversationId,
          currentName,
          onRename: async (newName) => {
            // History titles come from the v1 database. Write that first so a failed v2
            // cache update leaves the visible title correct.
            await updateListedConversationTopicSummary(conversationId, newName);
            await client.updateConversation(conversationId, newName);
            await refreshConversations();
          },
        }),
      );
    },
    [client, refreshConversations, showModal],
  );

  const attachMenuActions = React.useCallback(
    (conversations: Conversation[]) =>
      withConversationMenuActions(conversations, {
        onDeleteConversation: requestDeleteConversation,
        onRenameConversation: requestRenameConversation,
      }),
    [requestDeleteConversation, requestRenameConversation],
  );

  return React.useMemo(() => ({ attachMenuActions }), [attachMenuActions]);
};

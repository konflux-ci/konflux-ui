import * as React from 'react';
import {
  AIStateContext,
  useActiveConversation,
  useCreateNewConversation,
  useIsInitializing,
  useInProgress,
  useSetActiveConversation,
} from '@redhat-cloud-services/ai-react-state';
import { TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  KONFLUX_AI_HISTORY_BUSY,
  KONFLUX_AI_HISTORY_SELECT_RECOVERY,
} from '~/components/AIChat/const';
import { logger } from '~/monitoring/logger';

type ConversationCommandResult = { ok: true } | { ok: false; message: string };

const wrapCommandError = (message: string): string =>
  `${message} ${KONFLUX_AI_HISTORY_SELECT_RECOVERY}`;

const toError = (error: unknown, fallback: string): Error =>
  error instanceof Error ? error : new Error(String(error ?? fallback));

export type ConversationNavigation = {
  activeConversationId: string | null;
  commandError?: string;
  isCommandDisabled: boolean;
  clearCommandError: () => void;
  selectConversation: (conversationId: string) => Promise<ConversationCommandResult>;
  startNewChat: () => Promise<ConversationCommandResult>;
};

/**
 * Selects conversations and starts drafts while the active chat is idle.
 *
 * @returns Active conversation id, command failure text, and commands that reject when
 * the Red Hat state manager is still loading a conversation or streaming a response.
 */
export const useConversationNavigation = (): ConversationNavigation => {
  const { getState } = React.useContext(AIStateContext);
  const [commandError, setCommandError] = React.useState<string>();
  const activeConversation = useActiveConversation();
  const activeConversationId = activeConversation?.id ?? null;
  const isInitializing = useIsInitializing();
  const isInProgress = useInProgress();
  const createNewConversation = useCreateNewConversation();
  const setActiveConversation = useSetActiveConversation();

  const clearCommandError = React.useCallback(() => {
    setCommandError(undefined);
  }, []);

  const selectConversation = React.useCallback(
    async (conversationId: string): Promise<ConversationCommandResult> => {
      const manager = getState();
      if (manager.isInitializing() || manager.getMessageInProgress()) {
        return { ok: false, message: KONFLUX_AI_HISTORY_BUSY };
      }

      setCommandError(undefined);

      try {
        await setActiveConversation(conversationId);
        return { ok: true };
      } catch (error) {
        logger.error(
          'Failed to load Lightspeed conversation',
          toError(error, 'unknown selection failure'),
          { conversationId },
        );
        const message = wrapCommandError(getChatErrorMessage(error));
        setCommandError(message);
        return { ok: false, message };
      }
    },
    [getState, setActiveConversation],
  );

  const startNewChat = React.useCallback(async (): Promise<ConversationCommandResult> => {
    const manager = getState();
    if (manager.isInitializing() || manager.getMessageInProgress()) {
      return { ok: false, message: KONFLUX_AI_HISTORY_BUSY };
    }

    setCommandError(undefined);

    try {
      const currentId = getState().getActiveConversationId();
      await createNewConversation(currentId !== null && currentId !== TEMP_CONVERSATION_ID);
      return { ok: true };
    } catch (error) {
      logger.error('Failed to start new Lightspeed chat', toError(error, 'unknown create failure'));
      const message = wrapCommandError(getChatErrorMessage(error));
      setCommandError(message);
      return { ok: false, message };
    }
  }, [createNewConversation, getState]);

  return React.useMemo(
    () => ({
      activeConversationId,
      commandError,
      isCommandDisabled: isInitializing || isInProgress,
      clearCommandError,
      selectConversation,
      startNewChat,
    }),
    [
      activeConversationId,
      clearCommandError,
      commandError,
      isInitializing,
      isInProgress,
      selectConversation,
      startNewChat,
    ],
  );
};

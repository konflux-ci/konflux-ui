import * as React from 'react';
import {
  useActiveConversation,
  useCreateNewConversation,
  useInProgress,
  AIStateContext,
  useSetActiveConversation,
} from '@redhat-cloud-services/ai-react-state';
import { TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  KONFLUX_AI_HISTORY_BUSY,
  KONFLUX_AI_HISTORY_SELECT_RECOVERY,
} from '~/components/AIChat/const';
import { logger } from '~/monitoring/logger';

export type ConversationCommandResult = { ok: true } | { ok: false; message: string };

const withRecoveryGuidance = (message: string): string =>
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
 * Selects conversations and starts drafts against the shared AI session.
 *
 * @returns Active conversation id for row highlight, command failure text, and
 * select/new-chat commands that acquire the runtime navigation lock.
 */
export const useConversationNavigation = (): ConversationNavigation => {
  const { isNavigating, tryAcquireNavigation, releaseNavigation } = useAIChatRuntime();
  const [commandError, setCommandError] = React.useState<string>();
  const createNewConversation = useCreateNewConversation();
  const setActiveConversation = useSetActiveConversation();
  const activeConversation = useActiveConversation();
  const activeConversationId = activeConversation?.id ?? null;
  const { getState } = React.useContext(AIStateContext);
  const isInProgress = useInProgress();

  const clearCommandError = React.useCallback(() => {
    setCommandError(undefined);
  }, []);

  const selectConversation = React.useCallback(
    async (conversationId: string): Promise<ConversationCommandResult> => {
      if (!tryAcquireNavigation()) {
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
        const message = withRecoveryGuidance(getChatErrorMessage(error));
        setCommandError(message);
        return { ok: false, message };
      } finally {
        releaseNavigation();
      }
    },
    [releaseNavigation, setActiveConversation, tryAcquireNavigation],
  );

  const startNewChat = React.useCallback(async (): Promise<ConversationCommandResult> => {
    if (!tryAcquireNavigation()) {
      return { ok: false, message: KONFLUX_AI_HISTORY_BUSY };
    }

    setCommandError(undefined);

    try {
      const currentId = getState().getActiveConversationId();
      // Before the first send, the dock already displays an empty chat.
      if (currentId !== null) {
        await createNewConversation(currentId !== TEMP_CONVERSATION_ID);
      }
      return { ok: true };
    } catch (error) {
      logger.error('Failed to start new Lightspeed chat', toError(error, 'unknown create failure'));
      const message = withRecoveryGuidance(getChatErrorMessage(error));
      setCommandError(message);
      return { ok: false, message };
    } finally {
      releaseNavigation();
    }
  }, [getState, createNewConversation, releaseNavigation, tryAcquireNavigation]);

  return React.useMemo(
    () => ({
      activeConversationId,
      commandError,
      isCommandDisabled: isInProgress || isNavigating,
      clearCommandError,
      selectConversation,
      startNewChat,
    }),
    [
      activeConversationId,
      clearCommandError,
      commandError,
      isInProgress,
      isNavigating,
      selectConversation,
      startNewChat,
    ],
  );
};

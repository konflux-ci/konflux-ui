import * as React from 'react';
import {
  useActiveConversation,
  useCreateNewConversation,
  useInProgress,
  useMessages,
  useSetActiveConversation,
} from '@redhat-cloud-services/ai-react-state';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  KONFLUX_AI_HISTORY_BUSY,
  KONFLUX_AI_HISTORY_SELECT_RECOVERY,
} from '~/components/AIChat/const';
import {
  beginConversationSelectionObservation,
  clearConversationSelectionObservation,
  isTemporaryConversationId,
  takeConversationSelectionOutcome,
} from '~/lightspeed/conversation-history';
import { logger } from '~/monitoring/logger';

export type ConversationCommandResult =
  | { ok: true }
  | { ok: false; message: string };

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
 * select/new-chat commands that acquire the runtime navigation lock. Failures
 * mark the target unverified so sending stays disabled until recovery.
 */
export const useConversationNavigation = (): ConversationNavigation => {
  const {
    isNavigating,
    tryAcquireNavigation,
    releaseNavigation,
    setUnverifiedConversationId,
  } = useAIChatRuntime();
  const [commandError, setCommandError] = React.useState<string>();
  const createNewConversation = useCreateNewConversation();
  const setActiveConversation = useSetActiveConversation();
  const activeConversation = useActiveConversation();
  const activeConversationId = activeConversation?.id ?? null;
  const messages = useMessages();
  const isInProgress = useInProgress();

  const clearCommandError = React.useCallback(() => {
    setCommandError(undefined);
  }, []);

  const failSelection = React.useCallback(
    (conversationId: string, error: unknown): ConversationCommandResult => {
      logger.error(
        'Failed to load Lightspeed conversation',
        toError(error, 'unknown selection failure'),
        { conversationId },
      );
      const message = withRecoveryGuidance(getChatErrorMessage(error));
      setCommandError(message);
      setUnverifiedConversationId(conversationId);
      return { ok: false, message };
    },
    [setUnverifiedConversationId],
  );

  const selectConversation = React.useCallback(
    async (conversationId: string): Promise<ConversationCommandResult> => {
      if (isInProgress || !tryAcquireNavigation()) {
        return { ok: false, message: KONFLUX_AI_HISTORY_BUSY };
      }

      setCommandError(undefined);
      beginConversationSelectionObservation(conversationId);

      try {
        await setActiveConversation(conversationId);
        const outcome = takeConversationSelectionOutcome(conversationId);

        if (!outcome || outcome.kind === 'failure') {
          return failSelection(
            conversationId,
            outcome?.kind === 'failure' ? outcome.error : undefined,
          );
        }

        setUnverifiedConversationId(null);
        return { ok: true };
      } catch (error) {
        clearConversationSelectionObservation();
        return failSelection(conversationId, error);
      } finally {
        releaseNavigation();
      }
    },
    [
      failSelection,
      isInProgress,
      releaseNavigation,
      setActiveConversation,
      setUnverifiedConversationId,
      tryAcquireNavigation,
    ],
  );

  const startNewChat = React.useCallback(async (): Promise<ConversationCommandResult> => {
    if (isInProgress || !tryAcquireNavigation()) {
      return { ok: false, message: KONFLUX_AI_HISTORY_BUSY };
    }

    setCommandError(undefined);

    try {
      const forceCreate =
        Boolean(activeConversationId) &&
        !isTemporaryConversationId(activeConversationId) &&
        messages.length === 0;

      await createNewConversation(forceCreate);
      setUnverifiedConversationId(null);
      return { ok: true };
    } catch (error) {
      logger.error('Failed to start new Lightspeed chat', toError(error, 'unknown create failure'));
      const message = withRecoveryGuidance(getChatErrorMessage(error));
      setCommandError(message);
      return { ok: false, message };
    } finally {
      releaseNavigation();
    }
  }, [
    activeConversationId,
    createNewConversation,
    isInProgress,
    messages.length,
    releaseNavigation,
    setUnverifiedConversationId,
    tryAcquireNavigation,
  ]);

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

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
import { KONFLUX_AI_HISTORY_SELECT_RECOVERY } from '~/components/AIChat/const';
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

export type ConversationNavigation = {
  activeConversationId: string | null;
  commandError?: string;
  isCommandDisabled: boolean;
  clearCommandError: () => void;
  selectConversation: (conversationId: string) => Promise<ConversationCommandResult>;
  startNewChat: () => Promise<ConversationCommandResult>;
};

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

  const selectConversation = React.useCallback(
    async (conversationId: string): Promise<ConversationCommandResult> => {
      if (isInProgress || !tryAcquireNavigation()) {
        return { ok: false, message: 'Another conversation change is already in progress.' };
      }

      setCommandError(undefined);
      beginConversationSelectionObservation(conversationId);

      try {
        await setActiveConversation(conversationId);
        const outcome = takeConversationSelectionOutcome(conversationId);

        if (!outcome || outcome.kind === 'failure') {
          const error = outcome?.kind === 'failure' ? outcome.error : undefined;
          logger.error(
            'Failed to load Lightspeed conversation',
            error instanceof Error ? error : new Error(String(error ?? 'unknown selection failure')),
            { conversationId },
          );
          const message = withRecoveryGuidance(getChatErrorMessage(error));
          setCommandError(message);
          setUnverifiedConversationId(conversationId);
          return { ok: false, message };
        }

        setUnverifiedConversationId(null);
        return { ok: true };
      } catch (error) {
        clearConversationSelectionObservation();
        logger.error(
          'Failed to load Lightspeed conversation',
          error instanceof Error ? error : new Error(String(error)),
          { conversationId },
        );
        const message = withRecoveryGuidance(getChatErrorMessage(error));
        setCommandError(message);
        setUnverifiedConversationId(conversationId);
        return { ok: false, message };
      } finally {
        releaseNavigation();
      }
    },
    [
      isInProgress,
      releaseNavigation,
      setActiveConversation,
      setUnverifiedConversationId,
      tryAcquireNavigation,
    ],
  );

  const startNewChat = React.useCallback(async (): Promise<ConversationCommandResult> => {
    if (isInProgress || !tryAcquireNavigation()) {
      return { ok: false, message: 'Another conversation change is already in progress.' };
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
      logger.error(
        'Failed to start new Lightspeed chat',
        error instanceof Error ? error : new Error(String(error)),
      );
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
      activeConversationId: activeConversationId ?? null,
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

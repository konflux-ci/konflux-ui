import * as React from 'react';
import {
  AIStateContext,
  AIStateProvider,
  useActiveConversation,
} from '@redhat-cloud-services/ai-react-state';
import { AIChatRuntimeContext, type AIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { KONFLUX_AI_DELETED_CHAT_RECOVERY } from '~/components/AIChat/const';
import { useDeleteConversation } from '~/components/AIChat/history/useDeleteConversation';
import { useAIChatInit } from '~/components/AIChat/hooks/useAIChatInit';
import { useAIChatSend } from '~/components/AIChat/hooks/useAIChatSend';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';

type RuntimeProps = { onSessionChange: (session: AIChatSession | null) => void };

const SessionOwner: React.FC<React.PropsWithChildren<RuntimeProps>> = ({
  onSessionChange,
  children,
}) => {
  const { isInitializing, initError, retryInit } = useAIChatInit();
  const { isInProgress, sendError, clearSendError, sendMessage } = useAIChatSend();
  const activeConversation = useActiveConversation();
  const [isNavigating, setIsNavigating] = React.useState(false);
  const { getState } = React.useContext(AIStateContext);
  const navigationLockRef = React.useRef(false);

  const tryAcquireNavigation = React.useCallback(() => {
    if (navigationLockRef.current || getState().getMessageInProgress()) {
      return false;
    }
    navigationLockRef.current = true;
    setIsNavigating(true);
    return true;
  }, [getState]);

  const releaseNavigation = React.useCallback(() => {
    navigationLockRef.current = false;
    setIsNavigating(false);
  }, []);

  const { deleteConversation, deletedConversationId } = useDeleteConversation({
    tryAcquireNavigation,
    releaseNavigation,
  });
  const activeConversationDeleted =
    deletedConversationId !== undefined && activeConversation?.id === deletedConversationId;

  const isConversationLocked = Boolean(activeConversation?.locked);
  const isSendDisabled =
    isInitializing ||
    !!initError ||
    isInProgress ||
    isNavigating ||
    isConversationLocked ||
    activeConversationDeleted;
  const isSendDisabledRef = React.useRef(isSendDisabled);
  isSendDisabledRef.current = isSendDisabled;

  const runtime = React.useMemo<AIChatRuntime>(
    () => ({
      isNavigating,
      tryAcquireNavigation,
      releaseNavigation,
      deleteConversation,
    }),
    [isNavigating, tryAcquireNavigation, releaseNavigation, deleteConversation],
  );

  const session = React.useMemo<AIChatSession>(
    () => ({
      isInitializing,
      initError,
      retryInit,
      sendError: activeConversationDeleted ? KONFLUX_AI_DELETED_CHAT_RECOVERY : sendError,
      clearSendError,
      isSendDisabled,
      sendMessage: async (message) => {
        // Consult live state: a caller may hold a stale sendMessage reference.
        const { activeConversationId, conversations } = getState().getState();
        if (
          isSendDisabledRef.current ||
          navigationLockRef.current ||
          (activeConversationId && conversations[activeConversationId].locked)
        ) {
          return;
        }
        await sendMessage(message);
      },
    }),
    [
      activeConversationDeleted,
      clearSendError,
      getState,
      initError,
      isInitializing,
      isSendDisabled,
      retryInit,
      sendError,
      sendMessage,
    ],
  );

  // Publish commands and operation status across the lazy boundary, keeping routes mounted.
  React.useLayoutEffect(() => {
    onSessionChange(session);
    return () => onSessionChange(null);
  }, [onSessionChange, session]);

  return <AIChatRuntimeContext.Provider value={runtime}>{children}</AIChatRuntimeContext.Provider>;
};

const AIChatSessionRuntime: React.FC<React.PropsWithChildren<RuntimeProps>> = ({
  onSessionChange,
  children,
}) => (
  <AIStateProvider client={getLightspeedClient()}>
    <SessionOwner onSessionChange={onSessionChange}>{children}</SessionOwner>
  </AIStateProvider>
);

export default AIChatSessionRuntime;

import * as React from 'react';
import { AIStateProvider, useActiveConversation } from '@redhat-cloud-services/ai-react-state';
import {
  AIChatRuntimeContext,
  type AIChatRuntime,
} from '~/components/AIChat/AIChatRuntimeContext';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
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
  const [unverifiedConversationId, setUnverifiedConversationId] = React.useState<string | null>(
    null,
  );
  const [historyOpenRequestId, setHistoryOpenRequestId] = React.useState(0);
  const navigationLockRef = React.useRef(false);

  const tryAcquireNavigation = React.useCallback(() => {
    if (navigationLockRef.current || isInProgress) {
      return false;
    }
    navigationLockRef.current = true;
    setIsNavigating(true);
    return true;
  }, [isInProgress]);

  const releaseNavigation = React.useCallback(() => {
    navigationLockRef.current = false;
    setIsNavigating(false);
  }, []);

  const requestHistoryOpen = React.useCallback(() => {
    setHistoryOpenRequestId((current) => current + 1);
  }, []);

  const runtime = React.useMemo<AIChatRuntime>(
    () => ({
      isNavigating,
      unverifiedConversationId,
      setUnverifiedConversationId,
      tryAcquireNavigation,
      releaseNavigation,
      historyOpenRequestId,
      requestHistoryOpen,
    }),
    [
      historyOpenRequestId,
      isNavigating,
      releaseNavigation,
      requestHistoryOpen,
      tryAcquireNavigation,
      unverifiedConversationId,
    ],
  );

  const isConversationLocked = Boolean(activeConversation?.locked);
  const isSendDisabled =
    isInitializing ||
    !!initError ||
    isInProgress ||
    isNavigating ||
    !!unverifiedConversationId ||
    isConversationLocked;

  const session = React.useMemo<AIChatSession>(
    () => ({
      isInitializing,
      initError,
      retryInit,
      sendError,
      clearSendError,
      isSendDisabled,
      sendMessage: async (message) => {
        if (
          isInitializing ||
          initError ||
          isNavigating ||
          unverifiedConversationId ||
          isConversationLocked ||
          navigationLockRef.current
        ) {
          return;
        }
        await sendMessage(message);
      },
    }),
    [
      clearSendError,
      initError,
      isConversationLocked,
      isInitializing,
      isNavigating,
      isSendDisabled,
      retryInit,
      sendError,
      sendMessage,
      unverifiedConversationId,
    ],
  );

  // Publish commands and operation status across the lazy boundary, keeping routes mounted.
  React.useLayoutEffect(() => {
    onSessionChange(session);
    return () => onSessionChange(null);
  }, [onSessionChange, session]);

  return (
    <AIChatRuntimeContext.Provider value={runtime}>{children}</AIChatRuntimeContext.Provider>
  );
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

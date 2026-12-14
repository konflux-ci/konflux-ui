import * as React from 'react';
import {
  AIStateContext,
  AIStateProvider,
  useActiveConversation,
  useIsInitializing,
} from '@redhat-cloud-services/ai-react-state';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { useAIChatInit } from '~/components/AIChat/hooks/useAIChatInit';
import { useAIChatSend } from '~/components/AIChat/hooks/useAIChatSend';
import { createKonfluxStateManager } from '~/components/AIChat/state-manager';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';

type SessionRuntimeProps = {
  onSessionChange: (session: AIChatSession | null) => void;
};

const SessionOwner: React.FC<React.PropsWithChildren<SessionRuntimeProps>> = ({
  onSessionChange,
  children,
}) => {
  const { isInitializing, initError, retryInit } = useAIChatInit();
  const { isInProgress, sendError, clearSendError, sendMessage } = useAIChatSend();
  const { getState } = React.useContext(AIStateContext);
  const activeConversation = useActiveConversation();
  const isConversationInitializing = useIsInitializing();

  const isSendDisabled =
    isInitializing ||
    isConversationInitializing ||
    !!initError ||
    isInProgress ||
    Boolean(activeConversation?.locked);

  const session = React.useMemo<AIChatSession>(
    () => ({
      isInitializing,
      initError,
      retryInit,
      sendError,
      clearSendError,
      isSendDisabled,
      sendMessage: async (message) => {
        const state = getState().getState();
        if (
          isSendDisabled ||
          state.isInitializing ||
          state.messageInProgress ||
          Boolean(activeConversation?.locked)
        ) {
          return;
        }
        await sendMessage(message);
      },
    }),
    [
      activeConversation,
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

  React.useLayoutEffect(() => {
    onSessionChange(session);
    return () => onSessionChange(null);
  }, [onSessionChange, session]);

  return <>{children}</>;
};

const AIChatSessionRuntime: React.FC<React.PropsWithChildren<SessionRuntimeProps>> = ({
  onSessionChange,
  children,
}) => {
  const stateManager = React.useMemo(() => createKonfluxStateManager(getLightspeedClient()), []);

  return (
    <AIStateProvider stateManager={stateManager}>
      <SessionOwner onSessionChange={onSessionChange}>{children}</SessionOwner>
    </AIStateProvider>
  );
};

export default AIChatSessionRuntime;

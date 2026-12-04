import * as React from 'react';
import { AIStateProvider } from '@redhat-cloud-services/ai-react-state';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { useAIChatInit } from '~/components/AIChat/hooks/useAIChatInit';
import { useAIChatSend } from '~/components/AIChat/hooks/useAIChatSend';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';

type RuntimeProps = { onSessionChange: (session: AIChatSession | null) => void };

const SessionOwner: React.FC<RuntimeProps> = ({ onSessionChange }) => {
  const { isInitializing, initError, retryInit } = useAIChatInit();
  const { isInProgress, sendError, clearSendError, sendMessage } = useAIChatSend();
  const session = React.useMemo<AIChatSession>(
    () => ({
      isInitializing,
      initError,
      retryInit,
      sendError,
      clearSendError,
      isSendDisabled: isInitializing || !!initError || isInProgress,
      sendMessage: async (message) => {
        if (!isInitializing && !initError) {
          await sendMessage(message);
        }
      },
    }),
    [clearSendError, initError, isInProgress, isInitializing, retryInit, sendError, sendMessage],
  );

  // Publish commands and operation status across the lazy boundary, keeping routes mounted.
  React.useLayoutEffect(() => {
    onSessionChange(session);
    return () => onSessionChange(null);
  }, [onSessionChange, session]);
  return null;
};

const AIChatSessionRuntime: React.FC<React.PropsWithChildren<RuntimeProps>> = ({
  onSessionChange,
  children,
}) => (
  <AIStateProvider client={getLightspeedClient()}>
    <SessionOwner onSessionChange={onSessionChange} />
    {children}
  </AIStateProvider>
);

export default AIChatSessionRuntime;

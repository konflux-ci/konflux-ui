import * as React from 'react';
import { AIChatSessionContext, type AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { IfFeature } from '~/feature-flags/hooks';
import { useIsLightspeedAvailable } from '~/lightspeed/useIsLightspeedAvailable';
import { AsyncBoundary } from '~/shared/components/lazy-load/lazy';

const SessionRuntime = React.lazy(
  () => import('~/components/AIChat/AIChatSessionRuntime' /* webpackChunkName: "ai-chat-dock" */),
);

const ChatDock = React.lazy(
  () => import('~/components/AIChat/AIChatDock' /* webpackChunkName: "ai-chat-dock" */),
);

const AIChatAvailabilityGate: React.FC<{
  onSessionChange: (session: AIChatSession | null) => void;
}> = ({ onSessionChange }) => {
  const { isLightspeedAvailable } = useIsLightspeedAvailable();
  return isLightspeedAvailable ? (
    <AsyncBoundary loadingFallback={null} errorFallback={null}>
      <SessionRuntime onSessionChange={onSessionChange}>
        <ChatDock />
      </SessionRuntime>
    </AsyncBoundary>
  ) : null;
};

export const AIChatGate: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [session, setSession] = React.useState<AIChatSession | null>(null);
  return (
    <AIChatSessionContext.Provider value={session}>
      {children}
      <IfFeature flag="ai-chat">
        <AIChatAvailabilityGate onSessionChange={setSession} />
      </IfFeature>
    </AIChatSessionContext.Provider>
  );
};

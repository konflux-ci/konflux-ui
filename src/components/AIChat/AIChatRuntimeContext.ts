import { createContext, useContext } from 'react';

export type AIChatRuntime = {
  isNavigating: boolean;
  /** Failed selection target; keeps send disabled until recovery. */
  unverifiedConversationId: string | null;
  setUnverifiedConversationId: (conversationId: string | null) => void;
  tryAcquireNavigation: () => boolean;
  releaseNavigation: () => void;
  historyOpenRequestId: number;
  requestHistoryOpen: () => void;
};

export const AIChatRuntimeContext = createContext<AIChatRuntime | null>(null);

export const useAIChatRuntime = (): AIChatRuntime => {
  const runtime = useContext(AIChatRuntimeContext);
  if (!runtime) {
    throw new Error('useAIChatRuntime must be used within AIChatSessionRuntime');
  }
  return runtime;
};

import { createContext, useContext } from 'react';

export type AIChatRuntime = {
  isNavigating: boolean;
  tryAcquireNavigation: () => boolean;
  releaseNavigation: () => void;
  deleteConversation: (id: string) => Promise<void>;
};

export const AIChatRuntimeContext = createContext<AIChatRuntime | null>(null);

export const useAIChatRuntime = (): AIChatRuntime => {
  const runtime = useContext(AIChatRuntimeContext);
  if (!runtime) {
    throw new Error('useAIChatRuntime must be used within AIChatSessionRuntime');
  }
  return runtime;
};

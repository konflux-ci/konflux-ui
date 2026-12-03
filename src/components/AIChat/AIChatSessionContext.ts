import { createContext, useContext } from 'react';

export type AIChatSession = {
  isInitializing: boolean;
  initError?: string;
  sendError?: string;
  isSendDisabled: boolean;
  retryInit: () => void;
  clearSendError: () => void;
  sendMessage: (message: string) => Promise<void>;
};

export const AIChatSessionContext = createContext<AIChatSession | null>(null);

/** Available to routed features and the dock once the gated session has loaded. */
export const useAIChatSession = () => useContext(AIChatSessionContext);

import * as React from 'react';
import { Events } from '@redhat-cloud-services/ai-client-state';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import { logger } from '~/monitoring/logger';

type UseAIChatInitResult = {
  initError?: string;
  isInitializing: boolean;
  retryInit: () => void;
};

/**
 * Runs Lightspeed client `init()` once on mount under the Red Hat AI state provider.
 *
 * Must be called inside `AIStateProvider`.
 *
 * @returns `initError` is safe user-facing text for the last failed init, or undefined.
 * `isInitializing` is true while init is pending and no error has been recorded.
 * `retryInit` clears the current error and runs init again.
 */
export const useAIChatInit = (): UseAIChatInitResult => {
  const { getState, subscribe } = React.useContext(AIStateContext);
  const subscribeToInit = React.useCallback(
    (notify: () => void) => subscribe(Events.INITIALIZING_MESSAGES, notify),
    [subscribe],
  );
  const isInitialized = React.useSyncExternalStore(subscribeToInit, getState().isInitialized);
  const [initError, setInitError] = React.useState<string>();

  const retryInit = React.useCallback(() => {
    setInitError(undefined);
    void getState()
      .init()
      .catch((error: unknown) => {
        logger.error(
          'Failed to initialize Lightspeed client state',
          error instanceof Error ? error : new Error(String(error)),
        );
        setInitError(getChatErrorMessage(error));
      });
  }, [getState]);

  React.useEffect(() => {
    retryInit();
  }, [retryInit]);

  const resolvedIsInitializing = !initError && !isInitialized;

  return React.useMemo(
    () => ({
      initError,
      isInitializing: resolvedIsInitializing,
      retryInit,
    }),
    [initError, resolvedIsInitializing, retryInit],
  );
};

import * as React from 'react';
import { useInProgress, useSendStreamMessage } from '@redhat-cloud-services/ai-react-state';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import { logger } from '~/monitoring/logger';

type UseAIChatSendResult = {
  isInProgress: boolean;
  sendError?: string;
  clearSendError: () => void;
  sendMessage: (message: string) => Promise<void>;
};

/**
 * Sends streaming messages through the Red Hat AI state provider.
 *
 * Must be called inside `AIStateProvider`.
 *
 * @returns `sendError` is safe user-facing text for the last failed send, or undefined.
 * `clearSendError` clears it. `sendMessage` trims the message and ignores blank input
 * and calls made while a response is streaming or a previous send is still pending.
 * It never rejects; failures are reported through `sendError`.
 */
export const useAIChatSend = (): UseAIChatSendResult => {
  const [sendError, setSendError] = React.useState<string>();
  const sendStreamMessage = useSendStreamMessage();
  const isInProgress = useInProgress();
  const isSendingRef = React.useRef(false);

  const clearSendError = React.useCallback(() => {
    setSendError(undefined);
  }, []);

  const sendMessage = React.useCallback(
    async (message: string) => {
      const trimmedMessage = message.trim();
      if (!trimmedMessage || isInProgress || isSendingRef.current) {
        return;
      }

      isSendingRef.current = true;
      setSendError(undefined);

      try {
        await sendStreamMessage(trimmedMessage);
      } catch (error) {
        logger.error(
          'Konflux AI streaming query failed',
          error instanceof Error ? error : new Error(String(error)),
        );
        setSendError(getChatErrorMessage(error));
      } finally {
        isSendingRef.current = false;
      }
    },
    [isInProgress, sendStreamMessage],
  );

  return React.useMemo(
    () => ({ isInProgress, sendError, clearSendError, sendMessage }),
    [clearSendError, isInProgress, sendError, sendMessage],
  );
};

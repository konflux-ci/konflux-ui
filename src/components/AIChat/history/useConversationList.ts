import * as React from 'react';
import { useClient } from '@redhat-cloud-services/ai-react-state';
import type { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  normalizeConversationDetails,
  type ConversationRecord,
} from '~/lightspeed/conversation-history';
import { logger } from '~/monitoring/logger';

export type ConversationListResult = {
  records: ConversationRecord[];
  isLoading: boolean;
  listError?: string;
  refresh: () => Promise<void>;
};

/**
 * Loads conversation history records for the mounted chat session.
 *
 * Starts with empty `records`, `isLoading: false`, and no `listError`.
 * `refresh()` sets loading, clears `listError`, and always resolves: failures
 * surface through `listError` while previous `records` are retained. Only the
 * latest refresh for the mounted session may publish results.
 *
 * @returns Normalized records, pending/error state, and `refresh`.
 */
export const useConversationList = (): ConversationListResult => {
  const [records, setRecords] = React.useState<ConversationRecord[]>([]);
  const [listError, setListError] = React.useState<string>();
  const [isLoading, setIsLoading] = React.useState(false);
  const requestGenerationRef = React.useRef(0);
  const client = useClient<LightspeedClient>();

  const refresh = React.useCallback(async () => {
    const requestGeneration = requestGenerationRef.current + 1;
    requestGenerationRef.current = requestGeneration;
    setIsLoading(true);
    setListError(undefined);

    try {
      const response = await client.getConversations();
      if (requestGeneration !== requestGenerationRef.current) {
        return;
      }
      setRecords(normalizeConversationDetails(response.conversations));
    } catch (error) {
      if (requestGeneration !== requestGenerationRef.current) {
        return;
      }
      logger.error(
        'Failed to load Lightspeed conversations',
        error instanceof Error ? error : new Error(String(error)),
      );
      setListError(getChatErrorMessage(error));
    } finally {
      if (requestGeneration === requestGenerationRef.current) {
        setIsLoading(false);
      }
    }
  }, [client]);

  React.useEffect(
    () => () => {
      requestGenerationRef.current += 1;
    },
    [],
  );

  return React.useMemo(
    () => ({ records, isLoading, listError, refresh }),
    [isLoading, listError, records, refresh],
  );
};

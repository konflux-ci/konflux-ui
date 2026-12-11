import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useClient } from '@redhat-cloud-services/ai-react-state';
import type { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  normalizeConversationDetails,
  type ConversationRecord,
} from '~/lightspeed/conversation-history';
import { logger } from '~/monitoring/logger';

export const CONVERSATION_HISTORY_QUERY_KEY = ['ai-chat-conversations'] as const;

export type ConversationListResult = {
  records: ConversationRecord[];
  isLoading: boolean;
  listError?: string;
  refresh: () => Promise<void>;
};

/**
 * Loads and caches conversation history records in the mounted session.
 *
 * The query is intentionally disabled until `refresh()` is called so the
 * drawer can decide when to request fresh history.
 *
 * @returns Normalized records, fetch progress, user-facing error text, and
 * `refresh`.
 */
export const useConversationList = (): ConversationListResult => {
  const client = useClient<LightspeedClient>();
  const query = useQuery({
    queryKey: CONVERSATION_HISTORY_QUERY_KEY,
    queryFn: async () => {
      try {
        const response = await client.getConversations();
        return normalizeConversationDetails(response.conversations);
      } catch (error) {
        logger.error(
          'Failed to load Lightspeed conversations',
          error instanceof Error ? error : new Error(String(error)),
        );
        throw error;
      }
    },
    enabled: false,
    retry: false,
    staleTime: Infinity,
  });
  const { refetch } = query;
  const refresh = React.useCallback(async () => {
    await refetch();
  }, [refetch]);

  return React.useMemo(
    () => ({
      records: query.data ?? [],
      isLoading: query.isFetching,
      listError: query.error ? getChatErrorMessage(query.error) : undefined,
      refresh,
    }),
    [query.data, query.isFetching, query.error, refresh],
  );
};

import * as React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import type { KonfluxStateManager } from '~/components/AIChat/state-manager';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { createTestQueryClient } from '~/unit-test-utils';
import { CONVERSATION_HISTORY_QUERY_KEY } from '../useConversationList';
import { useDeleteConversation } from '../useDeleteConversation';

const record = (id: string, topicSummary?: string): ConversationRecord => ({
  id,
  createdAt: '2026-01-01',
  lastMessageAt: '2026-01-01',
  ...(topicSummary ? { topicSummary } : {}),
});

const renderDeleteConversation = () => {
  const queryClient = createTestQueryClient();
  const manager = {
    deleteConversation: jest.fn(),
    getState: jest.fn(() => ({ activeConversationId: 'other', messageInProgress: false })),
  } as unknown as KonfluxStateManager;
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AIStateContext.Provider value={{ getState: () => manager, subscribe: jest.fn() }}>
        {children}
      </AIStateContext.Provider>
    </QueryClientProvider>
  );
  return { ...renderHook(() => useDeleteConversation(), { wrapper }), manager, queryClient };
};

it('removes the deleted record again after a stale refresh', async () => {
  const { result, manager, queryClient } = renderDeleteConversation();
  let respondDelete!: () => void;
  jest.mocked(manager.deleteConversation).mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        respondDelete = resolve;
      }),
  );
  queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [record('a'), record('b')]);

  let deletion!: Promise<void>;
  act(() => {
    deletion = result.current('a');
  });
  await act(async () => {});
  expect(queryClient.getQueryData(CONVERSATION_HISTORY_QUERY_KEY)).toEqual([record('b')]);
  queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [record('a'), record('c')]);

  await act(async () => {
    respondDelete();
    await deletion;
  });
  expect(queryClient.getQueryData(CONVERSATION_HISTORY_QUERY_KEY)).toEqual([record('c')]);
});

it('restores only the failed record without losing newer history', async () => {
  const { result, manager, queryClient } = renderDeleteConversation();

  queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [record('failed'), record('kept')]);

  let rejectDelete!: (error: Error) => void;
  jest.mocked(manager.deleteConversation).mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, reject) => {
        rejectDelete = reject;
      }),
  );

  let deletion!: Promise<void>;
  act(() => {
    deletion = result.current('failed');
  });
  await act(async () => {});
  expect(queryClient.getQueryData(CONVERSATION_HISTORY_QUERY_KEY)).toEqual([record('kept')]);
  const newerRecord = record('failed', 'Newer title');
  queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [newerRecord, record('newer')]);

  await act(async () => {
    rejectDelete(new Error('delete failed'));
    await expect(deletion).rejects.toThrow('delete failed');
  });
  expect(queryClient.getQueryData(CONVERSATION_HISTORY_QUERY_KEY)).toEqual([
    newerRecord,
    record('newer'),
  ]);
});

it('reuses one request for duplicate deletions', async () => {
  const { result, manager, queryClient } = renderDeleteConversation();
  let respondDelete!: () => void;
  jest.mocked(manager.deleteConversation).mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        respondDelete = resolve;
      }),
  );
  queryClient.setQueryData(CONVERSATION_HISTORY_QUERY_KEY, [record('duplicate')]);

  let firstDelete!: Promise<void>;
  let secondDelete!: Promise<void>;
  act(() => {
    firstDelete = result.current('duplicate');
    secondDelete = result.current('duplicate');
  });
  await act(async () => {});
  expect(manager.deleteConversation).toHaveBeenCalledTimes(1);

  await act(async () => {
    respondDelete();
    await Promise.all([firstDelete, secondDelete]);
  });
  expect(manager.deleteConversation).toHaveBeenCalledTimes(1);
  expect(queryClient.getQueryData(CONVERSATION_HISTORY_QUERY_KEY)).toEqual([]);
});

import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { StateManager } from '@redhat-cloud-services/ai-client-state';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { useDeleteConversation } from '~/components/AIChat/history/useDeleteConversation';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';
import { createTestQueryClient } from '~/unit-test-utils';

const useConversationHistory = () => ({
  ...useConversationList(),
  deleteConversation: useDeleteConversation(),
});

describe('conversation history query', () => {
  it('optimistically removes a conversation and rolls back on failure', async () => {
    const client = {
      getConversations: jest.fn().mockResolvedValueOnce({
        conversations: [
          wireConversationDetails({
            id: 'remove',
            createdAt: '2026-03-01T00:00:00Z',
            lastMessageAt: '2026-03-01T00:00:00Z',
            topicSummary: 'Remove me',
          }),
          wireConversationDetails({
            id: 'remain',
            createdAt: '2026-03-02T00:00:00Z',
            lastMessageAt: '2026-03-02T00:00:00Z',
            topicSummary: 'Keep me',
          }),
        ],
      }),
      deleteConversation: jest.fn(),
    };

    const manager = {
      getClient: () => client,
      getState: () => ({
        activeConversationId: 'other',
        messageInProgress: false,
      }),
      deleteConversation: client.deleteConversation,
    } as unknown as StateManager & { deleteConversation: typeof client.deleteConversation };

    const contextValue = {
      getState: () => manager,
      subscribe: (_event: unknown, callback: () => void) => {
        callback();
        return () => undefined;
      },
    };

    const queryClient = createTestQueryClient();
    const { result } = renderHook(() => useConversationHistory(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <AIStateContext.Provider value={contextValue}>{children}</AIStateContext.Provider>
        </QueryClientProvider>
      ),
    });

    await act(async () => {
      await result.current.refresh();
    });
    await waitFor(() => expect(result.current.records).toHaveLength(2));

    let rejectDelete!: (reason?: unknown) => void;
    client.deleteConversation.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectDelete = reject;
        }),
    );

    let deletion!: Promise<void>;
    act(() => {
      deletion = result.current.deleteConversation('remove');
    });

    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(result.current.records[0]).toEqual(
      expect.objectContaining({ id: 'remain', topicSummary: 'Keep me' }),
    );

    await act(async () => {
      rejectDelete(new Error('delete failed'));
      await expect(deletion).rejects.toThrow('delete failed');
    });

    await waitFor(() => expect(result.current.records).toHaveLength(2));
    expect(result.current.records.map((record) => record.id)).toEqual(['remove', 'remain']);

    client.deleteConversation.mockResolvedValueOnce(undefined);
    await act(async () => {
      await result.current.deleteConversation('remove');
    });

    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(result.current.records[0]).toEqual(
      expect.objectContaining({ id: 'remain', topicSummary: 'Keep me' }),
    );
  });
});

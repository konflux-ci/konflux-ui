import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';
import { createTestQueryClient } from '~/unit-test-utils';

const mockGetConversations = jest.fn();
const mockUseClient = jest.fn();

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useClient: () => mockUseClient(),
}));

jest.mock('~/monitoring/logger', () => ({
  logger: { error: jest.fn() },
}));

const renderConversationList = () => {
  const queryClient = createTestQueryClient();
  return renderHook(() => useConversationList(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
};

describe('useConversationList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseClient.mockReturnValue({
      getConversations: mockGetConversations,
    } as unknown as LightspeedClient);
  });

  it('exposes loading while the request is pending', async () => {
    let resolveRefresh: (value: unknown) => void = () => undefined;
    mockGetConversations.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    const { result } = renderConversationList();

    let refresh!: Promise<void>;
    act(() => {
      refresh = result.current.refresh();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(true));

    await act(async () => {
      resolveRefresh({ conversations: [] });
      await refresh;
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it('keeps previous records and exposes a user-facing error when a refresh fails', async () => {
    mockGetConversations
      .mockResolvedValueOnce({
        conversations: [
          wireConversationDetails({
            id: 'kept',
            createdAt: '2026-01-01T00:00:00Z',
            lastMessageAt: '2026-01-01T00:00:00Z',
            topicSummary: 'Kept',
          }),
        ],
      })
      .mockRejectedValueOnce(new Error('boom'));

    const { result } = renderConversationList();

    await act(async () => {
      await result.current.refresh();
    });
    await waitFor(() => expect(result.current.records).toHaveLength(1));

    await act(async () => {
      await result.current.refresh();
    });

    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(result.current.listError).toBeTruthy();
    expect(result.current.records[0]).toEqual(
      expect.objectContaining({ id: 'kept', topicSummary: 'Kept' }),
    );
  });
});

import { act, renderHook, waitFor } from '@testing-library/react';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';

const mockGetConversations = jest.fn();
const mockUseClient = jest.fn();

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useClient: () => mockUseClient(),
}));

jest.mock('~/monitoring/logger', () => ({
  logger: { error: jest.fn() },
}));

describe('useConversationList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseClient.mockReturnValue({ getConversations: mockGetConversations });
  });

  it('publishes only the latest refresh result', async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    let resolveSecond: (value: unknown) => void = () => undefined;
    mockGetConversations
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSecond = resolve;
        }),
      );

    const { result } = renderHook(() => useConversationList());

    let firstRefresh: Promise<void> = Promise.resolve();
    let secondRefresh: Promise<void> = Promise.resolve();
    act(() => {
      firstRefresh = result.current.refresh();
      secondRefresh = result.current.refresh();
    });

    await act(async () => {
      resolveSecond({
        conversations: [
          wireConversationDetails({
            id: 'second',
            createdAt: '2026-02-01T00:00:00Z',
            lastMessageAt: '2026-02-01T00:00:00Z',
            topicSummary: 'Second',
          }),
        ],
      });
      await secondRefresh;
    });

    await act(async () => {
      resolveFirst({
        conversations: [
          wireConversationDetails({
            id: 'first',
            createdAt: '2026-01-01T00:00:00Z',
            lastMessageAt: '2026-01-01T00:00:00Z',
            topicSummary: 'First',
          }),
        ],
      });
      await firstRefresh;
    });

    await waitFor(() => {
      expect(result.current.records).toEqual([
        expect.objectContaining({ id: 'second', topicSummary: 'Second' }),
      ]);
      expect(result.current.isLoading).toBe(false);
    });
  });
});

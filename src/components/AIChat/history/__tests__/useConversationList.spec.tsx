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

  it('exposes loading while a refresh is pending', async () => {
    let resolveRefresh: (value: unknown) => void = () => undefined;
    mockGetConversations.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    const { result } = renderHook(() => useConversationList());

    let refresh!: Promise<void>;
    act(() => {
      refresh = result.current.refresh();
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      resolveRefresh({ conversations: [] });
      await refresh;
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
  });

  it('keeps previous records and exposes listError when the latest refresh fails', async () => {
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

    const { result } = renderHook(() => useConversationList());

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.records).toEqual([
      expect.objectContaining({ id: 'kept', topicSummary: 'Kept' }),
    ]);

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.listError).toBeTruthy();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.records).toEqual([
      expect.objectContaining({ id: 'kept', topicSummary: 'Kept' }),
    ]);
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

  it('ignores an older rejection after a newer success', async () => {
    let rejectFirst: (reason?: unknown) => void = () => undefined;
    let resolveSecond: (value: unknown) => void = () => undefined;
    mockGetConversations
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          rejectFirst = reject;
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
      rejectFirst(new Error('stale'));
      await firstRefresh;
    });

    await waitFor(() => {
      expect(result.current.records).toEqual([
        expect.objectContaining({ id: 'second', topicSummary: 'Second' }),
      ]);
      expect(result.current.listError).toBeUndefined();
      expect(result.current.isLoading).toBe(false);
    });
  });
});

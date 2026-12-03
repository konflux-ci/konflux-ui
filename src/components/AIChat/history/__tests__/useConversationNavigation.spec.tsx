import { act, renderHook } from '@testing-library/react';
import { LightspeedClientError } from '@redhat-cloud-services/lightspeed-client';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';
import {
  beginConversationSelectionObservation,
  installConversationSelectionObserver,
} from '~/lightspeed/conversation-history';

const mockCreateNewConversation = jest.fn();
const mockSetActiveConversation = jest.fn();
const mockTryAcquireNavigation = jest.fn();
const mockReleaseNavigation = jest.fn();
const mockSetUnverifiedConversationId = jest.fn();
const mockUseActiveConversation = jest.fn();
const mockUseMessages = jest.fn();
const mockUseInProgress = jest.fn();

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useCreateNewConversation: () => mockCreateNewConversation,
  useSetActiveConversation: () => mockSetActiveConversation,
  useActiveConversation: () => mockUseActiveConversation(),
  useMessages: () => mockUseMessages(),
  useInProgress: () => mockUseInProgress(),
}));

jest.mock('~/components/AIChat/AIChatRuntimeContext', () => ({
  useAIChatRuntime: () => ({
    isNavigating: false,
    tryAcquireNavigation: mockTryAcquireNavigation,
    releaseNavigation: mockReleaseNavigation,
    setUnverifiedConversationId: mockSetUnverifiedConversationId,
  }),
}));

jest.mock('~/monitoring/logger', () => ({
  logger: { error: jest.fn() },
}));

describe('useConversationNavigation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTryAcquireNavigation.mockReturnValue(true);
    mockUseInProgress.mockReturnValue(false);
    mockUseActiveConversation.mockReturnValue({ id: 'active', locked: false });
    mockUseMessages.mockReturnValue([{ id: 'm1' }]);
    mockCreateNewConversation.mockResolvedValue({ id: '__temp_lightspeed_conversation__' });
    mockSetActiveConversation.mockImplementation((conversationId: string) => {
      beginConversationSelectionObservation(conversationId);
      return Promise.resolve(undefined);
    });
  });

  it('rejects concurrent navigation before awaiting', async () => {
    mockTryAcquireNavigation.mockReturnValue(false);
    const { result } = renderHook(() => useConversationNavigation());

    await act(async () => {
      const outcome = await result.current.selectConversation('next');
      expect(outcome.ok).toBe(false);
    });

    expect(mockSetActiveConversation).not.toHaveBeenCalled();
  });

  it('marks selection unverified when no detail outcome was recorded', async () => {
    mockSetActiveConversation.mockResolvedValue(undefined);

    const { result } = renderHook(() => useConversationNavigation());

    await act(async () => {
      const outcome = await result.current.selectConversation('missing');
      expect(outcome.ok).toBe(false);
    });

    expect(mockSetUnverifiedConversationId).toHaveBeenCalledWith('missing');
    expect(mockReleaseNavigation).toHaveBeenCalledTimes(1);
    expect(result.current.commandError).toMatch(/try refreshing the list/i);
  });

  it('marks selection unverified when the observed detail read fails', async () => {
    mockSetActiveConversation.mockImplementation(async (conversationId: string) => {
      const client = installConversationSelectionObserver({
        getConversation: jest
          .fn()
          .mockRejectedValue(new LightspeedClientError(404, 'Not Found', 'gone')),
      } as never);
      await client.getConversation(conversationId).catch(() => undefined);
    });

    const { result } = renderHook(() => useConversationNavigation());

    await act(async () => {
      const outcome = await result.current.selectConversation('missing');
      expect(outcome.ok).toBe(false);
    });

    expect(mockSetUnverifiedConversationId).toHaveBeenCalledWith('missing');
    expect(mockReleaseNavigation).toHaveBeenCalledTimes(1);
    expect(result.current.commandError).toMatch(/not found/i);
  });

  it('force-creates a draft from an empty persisted conversation', async () => {
    mockUseActiveConversation.mockReturnValue({ id: 'persisted-empty', locked: false });
    mockUseMessages.mockReturnValue([]);

    const { result } = renderHook(() => useConversationNavigation());

    await act(async () => {
      const outcome = await result.current.startNewChat();
      expect(outcome.ok).toBe(true);
    });

    expect(mockCreateNewConversation).toHaveBeenCalledWith(true);
    expect(mockSetActiveConversation).not.toHaveBeenCalled();
    expect(mockSetUnverifiedConversationId).toHaveBeenCalledWith(null);
  });
});

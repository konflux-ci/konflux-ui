import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';

const mockRefresh = jest.fn();
const mockSelectConversation = jest.fn();
const mockStartNewChat = jest.fn();
const mockClearCommandError = jest.fn();
const mockRequestHistoryOpen = jest.fn();
const mockUseConversationList = jest.fn();
const mockUseConversationNavigation = jest.fn();
const mockUseAIChatRuntime = jest.fn();

jest.mock('~/components/AIChat/AIChatRuntimeContext', () => ({
  useAIChatRuntime: () => mockUseAIChatRuntime(),
}));

jest.mock('~/components/AIChat/history/useConversationList', () => ({
  useConversationList: () => mockUseConversationList(),
}));

jest.mock('~/components/AIChat/history/useConversationNavigation', () => ({
  useConversationNavigation: () => mockUseConversationNavigation(),
}));

jest.mock('~/components/AIChat/components/AIChatHeader', () => ({
  AIChatHeader: ({
    onToggleDrawer,
    historyToggleRef,
    isDrawerOpen,
  }: {
    onToggleDrawer: () => void;
    historyToggleRef?: React.Ref<HTMLButtonElement>;
    isDrawerOpen: boolean;
  }) => (
    <button
      type="button"
      ref={historyToggleRef}
      aria-expanded={isDrawerOpen}
      aria-label="Chat history menu"
      onClick={onToggleDrawer}
    >
      History
    </button>
  ),
}));

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav', () => ({
  __esModule: true,
  default: ({
    isDrawerOpen,
    conversations,
    isLoading,
    errorState,
    noResultsState,
    onSelectActiveItem,
    onNewChat,
    handleTextInputChange,
    searchInputProps,
    drawerContent,
  }: {
    isDrawerOpen: boolean;
    conversations: { id: string; text: string }[];
    isLoading?: boolean;
    errorState?: { titleText?: string; bodyText?: string; onClick?: () => void; hasButton?: boolean };
    noResultsState?: { titleText?: string; bodyText?: string };
    onSelectActiveItem?: (event?: React.MouseEvent, itemId?: string) => void;
    onNewChat?: () => void;
    handleTextInputChange?: (value: string) => void;
    searchInputProps?: { value?: string };
    drawerContent?: React.ReactNode;
  }) => (
    <div data-test="history-nav">
      {drawerContent}
      {isDrawerOpen ? (
        <div data-test="history-panel">
          {isLoading ? <div>Loading conversations</div> : null}
          {errorState ? (
            <div>
              <div>{errorState.titleText}</div>
              <div>{errorState.bodyText}</div>
              {errorState.hasButton ? (
                <button type="button" onClick={errorState.onClick}>
                  Retry loading conversations
                </button>
              ) : null}
            </div>
          ) : null}
          {noResultsState ? (
            <div>
              <div>{noResultsState.titleText}</div>
              <div>{noResultsState.bodyText}</div>
            </div>
          ) : null}
          <input
            aria-label="Search conversations"
            value={searchInputProps?.value ?? ''}
            onChange={(event) => handleTextInputChange?.(event.target.value)}
          />
          <ul>
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button type="button" onClick={() => onSelectActiveItem?.(undefined, conversation.id)}>
                  {conversation.text}
                </button>
              </li>
            ))}
          </ul>
          {onNewChat ? (
            <button type="button" onClick={onNewChat}>
              New chat
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  ),
}));

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotAlert', () => ({
  __esModule: true,
  default: ({ children, title }: { children: React.ReactNode; title?: string }) => (
    <div role="alert">
      <strong>{title}</strong>
      {children}
    </div>
  ),
}));

describe('AIChatHistoryDrawer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefresh.mockResolvedValue(undefined);
    mockSelectConversation.mockResolvedValue({ ok: true });
    mockStartNewChat.mockResolvedValue({ ok: true });
    mockUseAIChatRuntime.mockReturnValue({
      historyOpenRequestId: 0,
      requestHistoryOpen: mockRequestHistoryOpen,
      unverifiedConversationId: null,
    });
    mockUseConversationList.mockReturnValue({
      records: [
        {
          id: 'conv-1',
          createdAt: '2026-02-01T00:00:00Z',
          lastMessageAt: '2026-02-01T00:00:00Z',
          topicSummary: 'Pipeline failure',
        },
      ],
      isLoading: false,
      refresh: mockRefresh,
    });
    mockUseConversationNavigation.mockReturnValue({
      activeConversationId: 'conv-1',
      isCommandDisabled: false,
      clearCommandError: mockClearCommandError,
      selectConversation: mockSelectConversation,
      startNewChat: mockStartNewChat,
    });
  });

  it('refreshes once on open and filters by displayed label without extra refreshes', async () => {
    const user = userEvent.setup();
    render(
      <AIChatHistoryDrawer isHistoryEnabled isChatVisible onCloseChat={jest.fn()}>
        <div>chat body</div>
      </AIChatHistoryDrawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Pipeline failure' })).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Search conversations' }), 'missing');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('No results found')).toBeInTheDocument();
  });

  it('keeps the drawer open when selection fails', async () => {
    const user = userEvent.setup();
    mockSelectConversation.mockResolvedValue({ ok: false, message: 'gone' });

    render(
      <AIChatHistoryDrawer isHistoryEnabled isChatVisible onCloseChat={jest.fn()}>
        <div>chat body</div>
      </AIChatHistoryDrawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Pipeline failure' }));

    await waitFor(() => {
      expect(mockSelectConversation).toHaveBeenCalledWith('conv-1');
    });
    expect(screen.getByTestId('history-panel')).toBeInTheDocument();
  });

  it('closes the drawer after a successful selection', async () => {
    const user = userEvent.setup();

    render(
      <AIChatHistoryDrawer isHistoryEnabled isChatVisible onCloseChat={jest.fn()}>
        <div>chat body</div>
      </AIChatHistoryDrawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Pipeline failure' }));

    await waitFor(() => {
      expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
    });
  });

  it('shows selection recovery feedback without replacing the conversation list', async () => {
    const user = userEvent.setup();
    mockUseConversationNavigation.mockReturnValue({
      activeConversationId: 'conv-1',
      commandError: 'Conversation not found. Try refreshing the list.',
      isCommandDisabled: false,
      clearCommandError: mockClearCommandError,
      selectConversation: mockSelectConversation,
      startNewChat: mockStartNewChat,
    });

    render(
      <AIChatHistoryDrawer isHistoryEnabled isChatVisible onCloseChat={jest.fn()}>
        <div>chat body</div>
      </AIChatHistoryDrawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Conversation not found/);
    expect(screen.getByRole('button', { name: 'Pipeline failure' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument();
  });

  it('retries only the list request from the drawer error state', async () => {
    const user = userEvent.setup();
    mockUseConversationList.mockReturnValue({
      records: [],
      isLoading: false,
      listError: 'Unable to load conversations.',
      refresh: mockRefresh,
    });

    render(
      <AIChatHistoryDrawer isHistoryEnabled isChatVisible onCloseChat={jest.fn()}>
        <div>chat body</div>
      </AIChatHistoryDrawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Retry loading conversations' }));

    expect(mockRefresh).toHaveBeenCalledTimes(2);
    expect(mockClearCommandError).not.toHaveBeenCalled();
  });
});

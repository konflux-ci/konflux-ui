import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';

const mockRefresh = jest.fn();
const mockSelectConversation = jest.fn();
const mockStartNewChat = jest.fn();
const mockClearCommandError = jest.fn();
const mockUseConversationList = jest.fn();
const mockUseConversationNavigation = jest.fn();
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
    displayMode,
    onToggleDisplayMode,
    onClose,
  }: {
    onToggleDrawer: () => void;
    historyToggleRef?: React.Ref<HTMLButtonElement>;
    isDrawerOpen: boolean;
    displayMode: ChatbotDisplayMode;
    onToggleDisplayMode: () => void;
    onClose: () => void;
  }) => (
    <>
      <button
        type="button"
        ref={historyToggleRef}
        aria-expanded={isDrawerOpen}
        aria-label="Chat history menu"
        onClick={onToggleDrawer}
      >
        History
      </button>
      <button
        type="button"
        aria-pressed={displayMode === ChatbotDisplayMode.fullscreen}
        onClick={onToggleDisplayMode}
      >
        Display mode
      </button>
      <button type="button" aria-label="Close" onClick={onClose}>
        Close
      </button>
    </>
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
    searchToolbar,
    drawerContent,
  }: {
    isDrawerOpen: boolean;
    conversations: { id: string; text: string }[];
    isLoading?: boolean;
    errorState?: {
      titleText?: string;
      bodyText?: string;
      onClick?: () => void;
      hasButton?: boolean;
    };
    noResultsState?: { titleText?: string; bodyText?: string };
    onSelectActiveItem?: (event?: React.MouseEvent, itemId?: string) => void;
    onNewChat?: () => void;
    searchToolbar?: React.ReactNode;
    drawerContent?: React.ReactNode;
  }) => (
    <div data-test="history-nav">
      {drawerContent}
      {isDrawerOpen ? (
        <div data-test="history-panel">
          {searchToolbar}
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
          <ul>
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  onClick={() => onSelectActiveItem?.(undefined, conversation.id)}
                >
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

const DrawerHarness: React.FC<{
  displayMode?: ChatbotDisplayMode;
  onToggleDisplayMode?: () => void;
  onCloseChat?: () => void;
}> = ({ displayMode = ChatbotDisplayMode.default, onToggleDisplayMode, onCloseChat }) => {
  const { isDrawerOpen, setIsDrawerOpen, toggleRef, closeOnSuccess } = useHistoryDrawer(true);

  return (
    <AIChatHistoryDrawer
      isHistoryEnabled
      isDrawerOpen={isDrawerOpen}
      setIsDrawerOpen={setIsDrawerOpen}
      historyToggleRef={toggleRef}
      closeOnSuccess={closeOnSuccess}
      displayMode={displayMode}
      onToggleDisplayMode={onToggleDisplayMode ?? jest.fn()}
      onCloseChat={onCloseChat ?? jest.fn()}
    >
      <div>chat body</div>
    </AIChatHistoryDrawer>
  );
};

const renderDrawer = (
  overrides: {
    displayMode?: ChatbotDisplayMode;
    onToggleDisplayMode?: jest.Mock;
    onCloseChat?: jest.Mock;
  } = {},
) => {
  const onToggleDisplayMode = overrides.onToggleDisplayMode ?? jest.fn();
  const onCloseChat = overrides.onCloseChat ?? jest.fn();

  render(
    <DrawerHarness
      displayMode={overrides.displayMode}
      onToggleDisplayMode={onToggleDisplayMode}
      onCloseChat={onCloseChat}
    />,
  );

  return { onToggleDisplayMode, onCloseChat };
};

describe('AIChatHistoryDrawer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefresh.mockResolvedValue(undefined);
    mockSelectConversation.mockResolvedValue({ ok: true });
    mockStartNewChat.mockResolvedValue({ ok: true });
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
    renderDrawer();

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

    renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Pipeline failure' }));

    await waitFor(() => {
      expect(mockSelectConversation).toHaveBeenCalledWith('conv-1');
    });
    expect(screen.getByTestId('history-panel')).toBeInTheDocument();
  });

  it('closes the drawer after a successful selection without closing the chat', async () => {
    const user = userEvent.setup();
    const onCloseChat = jest.fn();

    renderDrawer({ onCloseChat });

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Pipeline failure' }));

    await waitFor(() => {
      expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
    });
    expect(onCloseChat).not.toHaveBeenCalled();
  });

  it('closes only the drawer when Close is pressed while history is open', async () => {
    const user = userEvent.setup();
    const onCloseChat = jest.fn();

    renderDrawer({ onCloseChat });

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    expect(screen.getByTestId('history-panel')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
    expect(onCloseChat).not.toHaveBeenCalled();
  });

  it('keeps a reopened drawer open when an earlier selection completes', async () => {
    const user = userEvent.setup();
    let finish: (result: { ok: boolean }) => void;
    const selection = new Promise<{ ok: boolean }>((resolve) => {
      finish = resolve;
    });
    mockSelectConversation.mockReturnValue(selection);
    renderDrawer();

    const toggle = screen.getByRole('button', { name: 'Chat history menu' });
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Pipeline failure' }));
    await user.click(toggle);
    await user.click(toggle);
    await act(async () => {
      finish({ ok: true });
      await selection;
    });

    expect(screen.getByTestId('history-panel')).toBeVisible();
    expect(mockRefresh).toHaveBeenCalledTimes(2);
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

    renderDrawer();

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

    renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Chat history menu' }));
    await user.click(screen.getByRole('button', { name: 'Retry loading conversations' }));

    expect(mockRefresh).toHaveBeenCalledTimes(2);
    expect(mockClearCommandError).not.toHaveBeenCalled();
  });

  it('forwards a maximized display mode and the toggle from fullscreen', async () => {
    const user = userEvent.setup();
    const { onToggleDisplayMode } = renderDrawer({
      displayMode: ChatbotDisplayMode.fullscreen,
    });

    const displayModeButton = screen.getByRole('button', { name: 'Display mode' });
    expect(displayModeButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(displayModeButton);

    expect(onToggleDisplayMode).toHaveBeenCalledTimes(1);
  });
});

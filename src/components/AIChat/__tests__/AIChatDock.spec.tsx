import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AIChatDock from '~/components/AIChat/AIChatDock';

const mockUseAIChatSession = jest.fn();
const mockAIChatFooter = jest.fn();

jest.mock('~/components/AIChat/AIChatSessionContext', () => ({
  useAIChatSession: () => mockUseAIChatSession(),
}));

jest.mock('~/components/AIChat/components/AIChatToggle', () => ({
  AIChatToggle: ({ onToggle }: { onToggle: () => void }) => (
    <button type="button" onClick={onToggle}>
      Toggle chat
    </button>
  ),
}));

jest.mock('~/components/AIChat/components/AIChatPanel', () => ({
  AIChatPanel: ({
    children,
    displayMode,
    isVisible,
  }: {
    children: React.ReactNode;
    displayMode: string;
    isVisible: boolean;
  }) => (
    <div
      className={`pf-chatbot pf-chatbot--${displayMode}${isVisible ? ' pf-chatbot--visible' : ' pf-chatbot--hidden'}`}
    >
      {children}
    </div>
  ),
}));

jest.mock('~/components/AIChat/history/AIChatHistoryDrawer', () => ({
  AIChatHistoryDrawer: ({
    children,
    isDrawerOpen,
    setIsDrawerOpen,
    onToggleDisplayMode,
    onCloseChat,
  }: {
    children: React.ReactNode;
    isDrawerOpen: boolean;
    setIsDrawerOpen: (isOpen: boolean) => void;
    onToggleDisplayMode: () => void;
    onCloseChat: () => void;
  }) => (
    <>
      <button type="button" onClick={() => setIsDrawerOpen(true)}>
        Open history
      </button>
      {isDrawerOpen ? <div data-test="history-panel">History</div> : null}
      <button type="button" onClick={onToggleDisplayMode}>
        Maximize
      </button>
      <button type="button" onClick={onCloseChat}>
        Close chat
      </button>
      {children}
    </>
  ),
}));

jest.mock('~/components/AIChat/components/AIChatMessageList', () => ({
  AIChatMessageList: () => null,
}));

jest.mock('~/components/AIChat/components/AIChatFooter', () => ({
  AIChatFooter: (props: unknown) => {
    mockAIChatFooter(props);
    return null;
  },
}));

const getChatbot = () => document.querySelector('.pf-chatbot');

describe('AIChatDock', () => {
  const clearSendError = jest.fn();
  const retryInit = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAIChatSession.mockReturnValue({
      isInitializing: false,
      isSendDisabled: false,
      retryInit,
      clearSendError,
      sendMessage: jest.fn(),
    });
  });

  it('renders the toggle inside the AI Chat landmark', () => {
    render(<AIChatDock />);

    const landmark = screen.getByRole('complementary', { name: 'AI Chat' });

    expect(landmark.tagName).toBe('ASIDE');
    expect(landmark).not.toHaveAttribute('role');
    expect(landmark.parentElement).toBe(document.body);
    expect(landmark).toContainElement(screen.getByRole('button', { name: 'Toggle chat' }));
  });

  it('does not retry initialization when opening a healthy chat panel', async () => {
    const user = userEvent.setup();

    render(<AIChatDock />);
    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));

    expect(clearSendError).toHaveBeenCalledTimes(1);
    expect(retryInit).not.toHaveBeenCalled();
  });

  it('retries initialization when opening after an initialization error', async () => {
    const user = userEvent.setup();
    mockUseAIChatSession.mockReturnValue({
      clearSendError,
      initError: 'Initialization failed',
      isInitializing: false,
      retryInit,
    });

    render(<AIChatDock />);
    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));

    expect(retryInit).toHaveBeenCalledTimes(1);
  });

  it('allows sending after a send error when initialization is healthy', () => {
    mockUseAIChatSession.mockReturnValue({
      isSendDisabled: false,
      sendError: 'Sending failed',
      clearSendError,
      sendMessage: jest.fn(),
    });

    render(<AIChatDock />);

    expect(mockAIChatFooter).toHaveBeenLastCalledWith(
      expect.objectContaining({ isSendDisabled: false }),
    );
  });

  it('toggles between the floating panel and fullscreen while the chat stays open', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--default');
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    await user.click(screen.getByRole('button', { name: 'Maximize' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--fullscreen');
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
    expect(screen.getByRole('status')).toHaveTextContent('Chat maximized');

    await user.click(screen.getByRole('button', { name: 'Maximize' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--default');
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
  });

  it('returns to the floating panel after the toggle hides a maximized chat', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Maximize' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--fullscreen');

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--default');
    expect(getChatbot()).toHaveClass('pf-chatbot--hidden');
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
  });

  it('returns to the floating panel after the header close button hides a maximized chat', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Maximize' }));
    await user.click(screen.getByRole('button', { name: 'Close chat' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--default');
    expect(getChatbot()).toHaveClass('pf-chatbot--hidden');
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
  });
});

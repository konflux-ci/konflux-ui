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
  }) => {
    const [isMenuOpen, setIsMenuOpen] = React.useState(false);

    // Mimic PatternFly Dropdown: close on bubble Escape unless a modal owns it.
    React.useEffect(() => {
      if (!isMenuOpen) {
        return undefined;
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !document.querySelector('.pf-v6-c-modal-box')) {
          setIsMenuOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [isMenuOpen]);

    return (
      <>
        <button type="button" onClick={() => setIsDrawerOpen(true)}>
          Open history
        </button>
        {isDrawerOpen ? (
          <div data-test="history-panel">
            History
            <div className="pf-chatbot__history-menu" role="menu" />
            <input aria-label="Search history" />
            <button
              type="button"
              className="pf-chatbot__history-actions"
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen(true)}
            >
              Open row menu
            </button>
            {isMenuOpen ? (
              <div className="pf-chatbot__selections" role="menu">
                <button type="button" role="menuitem" onClick={() => setIsMenuOpen(false)}>
                  Rename
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <button type="button" onClick={onToggleDisplayMode}>
          Maximize
        </button>
        <button type="button" onClick={onCloseChat}>
          Close chat
        </button>
        {children}
      </>
    );
  },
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

  it('leaves fullscreen on Escape while keeping the floating chat open', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Maximize' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--fullscreen');

    await user.keyboard('{Escape}');

    expect(getChatbot()).toHaveClass('pf-chatbot--default');
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
  });

  it('closes only the history drawer on Escape while the chat stays open', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Open history' }));

    expect(screen.getByTestId('history-panel')).toBeInTheDocument();
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');

    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
  });

  it('closes the history drawer on Escape while the search field has focus', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Open history' }));
    await user.click(screen.getByRole('textbox', { name: 'Search history' }));

    expect(screen.getByTestId('history-panel')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
  });

  it('closes the conversation row menu on Escape and leaves history open', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
    await user.click(screen.getByRole('button', { name: 'Open history' }));
    await user.click(screen.getByRole('button', { name: 'Open row menu' }));

    expect(document.querySelector('.pf-chatbot__selections')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open row menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('history-panel')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(document.querySelector('.pf-chatbot__selections')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open row menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByTestId('history-panel')).toBeInTheDocument();
    expect(getChatbot()).toHaveClass('pf-chatbot--visible');
  });

  it('leaves history and the row menu open on Escape while a rename/delete modal is present', async () => {
    const user = userEvent.setup();
    const portal = document.createElement('div');
    portal.id = 'hacDev-modal-container';
    const modal = document.createElement('div');
    modal.className = 'pf-v6-c-modal-box';
    portal.appendChild(modal);
    document.body.appendChild(portal);

    try {
      render(<AIChatDock />);

      await user.click(screen.getByRole('button', { name: 'Toggle chat' }));
      await user.click(screen.getByRole('button', { name: 'Open history' }));
      await user.click(screen.getByRole('button', { name: 'Open row menu' }));

      expect(document.querySelector('.pf-chatbot__selections')).toBeInTheDocument();
      expect(screen.getByTestId('history-panel')).toBeInTheDocument();

      await user.keyboard('{Escape}');

      // Modal owns Escape; drawer and row menu stay for PatternFly's modal handler.
      expect(document.querySelector('.pf-chatbot__selections')).toBeInTheDocument();
      expect(screen.getByTestId('history-panel')).toBeInTheDocument();
      expect(getChatbot()).toHaveClass('pf-chatbot--visible');
    } finally {
      portal.remove();
    }
  });

  it('hides the floating chat on Escape', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    await user.click(screen.getByRole('button', { name: 'Toggle chat' }));

    expect(getChatbot()).toHaveClass('pf-chatbot--visible');

    await user.keyboard('{Escape}');

    expect(getChatbot()).toHaveClass('pf-chatbot--hidden');
  });

  it('ignores Escape when the chat is already hidden', async () => {
    const user = userEvent.setup();
    render(<AIChatDock />);

    expect(getChatbot()).toHaveClass('pf-chatbot--hidden');

    await user.keyboard('{Escape}');

    expect(getChatbot()).toHaveClass('pf-chatbot--hidden');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

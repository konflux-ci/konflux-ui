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
  AIChatPanel: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('~/components/AIChat/history/AIChatHistoryDrawer', () => ({
  AIChatHistoryDrawer: ({ children }: { children: React.ReactNode }) => <>{children}</>,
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
    expect(landmark).toHaveAttribute('id', 'konflux-ai-chat');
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
});

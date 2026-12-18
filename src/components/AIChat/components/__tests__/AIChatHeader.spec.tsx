import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatDisplayModeButton } from '~/components/AIChat/components/AIChatDisplayModeButton';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotHeader', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  ChatbotHeaderMain: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ChatbotHeaderTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ChatbotHeaderActions: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ChatbotHeaderCloseButton: ({ onClick }: { onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      Close
    </button>
  ),
  ChatbotHeaderMenu: React.forwardRef<
    HTMLButtonElement,
    { onMenuToggle: () => void; 'aria-expanded'?: boolean }
  >(function MockChatbotHeaderMenu({ onMenuToggle, 'aria-expanded': ariaExpanded }, ref) {
    return (
      <button type="button" ref={ref} aria-expanded={ariaExpanded} onClick={onMenuToggle}>
        History
      </button>
    );
  }),
}));

jest.mock('~/assets/konflux-logo.svg', () => ({
  __esModule: true,
  default: ({ 'aria-label': ariaLabel }: { 'aria-label'?: string }) => (
    <svg aria-label={ariaLabel} />
  ),
}));

describe('AIChatHeader', () => {
  it('renders branding, history toggle, actions, and closes on request', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onToggleDrawer = jest.fn();
    const onToggleDisplayMode = jest.fn();

    render(
      <AIChatHeader
        isDrawerOpen
        isHistoryEnabled
        actions={<AIChatDisplayModeButton isMaximized={false} onToggle={onToggleDisplayMode} />}
        onClose={onClose}
        onToggleDrawer={onToggleDrawer}
      />,
    );

    expect(screen.getByLabelText('Konflux')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Maximize chat' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const historyButton = screen.getByRole('button', { name: 'History' });
    expect(historyButton).toHaveAttribute('aria-expanded', 'true');
    await user.click(historyButton);
    expect(onToggleDrawer).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hides the history toggle until initialization succeeds', () => {
    render(
      <AIChatHeader
        isDrawerOpen={false}
        isHistoryEnabled={false}
        onClose={jest.fn()}
        onToggleDrawer={jest.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'History' })).not.toBeInTheDocument();
  });

  it('renders provided header actions', async () => {
    const user = userEvent.setup();
    const onToggleDisplayMode = jest.fn();

    render(
      <AIChatHeader
        isDrawerOpen={false}
        isHistoryEnabled
        actions={<AIChatDisplayModeButton isMaximized onToggle={onToggleDisplayMode} />}
        onClose={jest.fn()}
        onToggleDrawer={jest.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Minimize chat' }));

    expect(onToggleDisplayMode).toHaveBeenCalledTimes(1);
  });
});

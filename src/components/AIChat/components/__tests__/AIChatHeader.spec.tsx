import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';
import {
  KONFLUX_AI_MAXIMIZE_ARIA_LABEL,
  KONFLUX_AI_MINIMIZE_ARIA_LABEL,
} from '~/components/AIChat/const';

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
  it('renders branding, history toggle, maximize, and closes on request', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onToggleDrawer = jest.fn();
    const onToggleDisplayMode = jest.fn();

    render(
      <AIChatHeader
        isDrawerOpen
        isHistoryEnabled
        displayMode={ChatbotDisplayMode.default}
        onClose={onClose}
        onToggleDrawer={onToggleDrawer}
        onToggleDisplayMode={onToggleDisplayMode}
      />,
    );

    expect(screen.getByLabelText('Konflux')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: KONFLUX_AI_MAXIMIZE_ARIA_LABEL })).toHaveAttribute(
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
        displayMode={ChatbotDisplayMode.default}
        onClose={jest.fn()}
        onToggleDrawer={jest.fn()}
        onToggleDisplayMode={jest.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'History' })).not.toBeInTheDocument();
  });

  it('toggles display mode from the header', async () => {
    const user = userEvent.setup();
    const onToggleDisplayMode = jest.fn();

    render(
      <AIChatHeader
        isDrawerOpen={false}
        isHistoryEnabled
        displayMode={ChatbotDisplayMode.fullscreen}
        onClose={jest.fn()}
        onToggleDrawer={jest.fn()}
        onToggleDisplayMode={onToggleDisplayMode}
      />,
    );

    await user.click(screen.getByRole('button', { name: KONFLUX_AI_MINIMIZE_ARIA_LABEL }));

    expect(onToggleDisplayMode).toHaveBeenCalledTimes(1);
  });
});

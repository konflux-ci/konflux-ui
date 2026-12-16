import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatDisplayModeButton } from '~/components/AIChat/components/AIChatDisplayModeButton';

describe('AIChatDisplayModeButton', () => {
  it('offers maximize and calls the toggle', async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();

    render(<AIChatDisplayModeButton isMaximized={false} onToggle={onToggle} />);

    const button = screen.getByRole('button', { name: 'Maximize chat' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
    await user.click(button);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('offers minimize when the chat is maximized', () => {
    render(<AIChatDisplayModeButton isMaximized onToggle={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Minimize chat' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Chat maximized');
  });

  it('announces from isMaximized', () => {
    const { rerender } = render(
      <AIChatDisplayModeButton isMaximized={false} onToggle={jest.fn()} />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');

    rerender(<AIChatDisplayModeButton isMaximized onToggle={jest.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Chat maximized');

    rerender(<AIChatDisplayModeButton isMaximized={false} onToggle={jest.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Chat minimized');
  });
});

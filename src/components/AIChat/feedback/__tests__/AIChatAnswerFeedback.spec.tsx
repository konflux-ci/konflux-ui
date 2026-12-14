import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatAnswerFeedback } from '~/components/AIChat/feedback/AIChatAnswerFeedback';

jest.mock('@patternfly/chatbot/dist/dynamic/Message', () => ({
  __esModule: true,
  default: ({
    content,
    name,
    extraContent,
  }: {
    content?: string;
    name?: string;
    extraContent?: { afterMainContent?: React.ReactNode };
  }) => (
    <div data-test="feedback-bot-message">
      <span>{name}</span>
      <span>{content}</span>
      {extraContent?.afterMainContent}
    </div>
  ),
}));

describe('AIChatAnswerFeedback', () => {
  it('asks as the assistant with stars and can be dismissed', async () => {
    const user = userEvent.setup();
    const onRate = jest.fn();
    const onDismiss = jest.fn();

    render(
      <AIChatAnswerFeedback phase="form" rating={null} onRate={onRate} onDismiss={onDismiss} />,
    );

    expect(screen.getByText('Konflux Assistant')).toBeInTheDocument();
    expect(screen.getByText('How satisfied are you with this answer?')).toBeInTheDocument();
    expect(screen.queryByText('Not now')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /5 stars: Very satisfied/i }));
    expect(onRate).toHaveBeenCalledWith(5);

    await user.click(screen.getByRole('button', { name: 'Dismiss feedback' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows the thank-you message as a bot reply after submit', () => {
    render(
      <AIChatAnswerFeedback phase="complete" rating={4} onRate={jest.fn()} onDismiss={jest.fn()} />,
    );

    expect(screen.getByTestId('ai-chat-answer-feedback-thanks')).toHaveTextContent(
      'Thanks for your feedback',
    );
    expect(screen.getByText('Konflux Assistant')).toBeInTheDocument();
  });
});

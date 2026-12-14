import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatAnswerFeedback } from '~/components/AIChat/feedback/AIChatAnswerFeedback';
import { THUMBS_UP_RATING } from '~/components/AIChat/feedback/thumbs-actions';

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
  it('asks as the assistant with thumbs and can be dismissed', async () => {
    const user = userEvent.setup();
    const onRate = jest.fn();
    const onDismiss = jest.fn();

    render(
      <AIChatAnswerFeedback phase="form" rating={null} onRate={onRate} onDismiss={onDismiss} />,
    );

    expect(screen.getByText('Konflux Assistant')).toBeInTheDocument();
    expect(screen.getByText('Was this answer helpful?')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Good response' }));
    expect(onRate).toHaveBeenCalledWith(THUMBS_UP_RATING);

    await user.click(screen.getByRole('button', { name: 'Dismiss feedback' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows the thank-you message as a bot reply after submit', () => {
    render(
      <AIChatAnswerFeedback
        phase="complete"
        rating={THUMBS_UP_RATING}
        onRate={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );

    expect(screen.getByTestId('ai-chat-answer-feedback-thanks')).toHaveTextContent(
      'Thanks for your feedback',
    );
    expect(screen.getByText('Konflux Assistant')).toBeInTheDocument();
  });
});

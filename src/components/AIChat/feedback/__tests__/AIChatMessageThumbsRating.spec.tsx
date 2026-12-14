import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatMessageThumbsRating } from '~/components/AIChat/feedback/AIChatMessageThumbsRating';
import {
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';

describe('AIChatMessageThumbsRating', () => {
  it('selects a thumb rating and shows only that label on hover', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    render(<AIChatMessageThumbsRating value={null} onChange={onChange} />);

    expect(screen.getByText('Helpful')).toHaveClass('ai-chat__thumb-label--hidden');

    await user.hover(screen.getByRole('radio', { name: 'Good response' }));
    expect(screen.getByText('Helpful')).not.toHaveClass('ai-chat__thumb-label--hidden');
    expect(screen.getByText('Not helpful')).toHaveClass('ai-chat__thumb-label--hidden');

    await user.click(screen.getByRole('radio', { name: 'Good response' }));
    expect(onChange).toHaveBeenCalledWith(THUMBS_UP_RATING);

    await user.click(screen.getByRole('radio', { name: 'Bad response' }));
    expect(onChange).toHaveBeenCalledWith(THUMBS_DOWN_RATING);
  });
});

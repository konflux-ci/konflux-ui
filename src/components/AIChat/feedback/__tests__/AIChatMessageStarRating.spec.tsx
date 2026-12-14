import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatMessageStarRating } from '~/components/AIChat/feedback/AIChatMessageStarRating';

describe('AIChatMessageStarRating', () => {
  it('selects a star rating and shows only that star label on hover', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    render(<AIChatMessageStarRating value={null} onChange={onChange} />);

    expect(screen.getByText('Satisfied')).toHaveClass('ai-chat__star-label--hidden');

    await user.hover(screen.getByRole('radio', { name: /4 stars: Satisfied/i }));
    expect(screen.getByText('Satisfied')).not.toHaveClass('ai-chat__star-label--hidden');
    expect(screen.getByText('Very satisfied')).toHaveClass('ai-chat__star-label--hidden');

    await user.click(screen.getByRole('radio', { name: /4 stars: Satisfied/i }));
    expect(onChange).toHaveBeenCalledWith(4);
  });
});

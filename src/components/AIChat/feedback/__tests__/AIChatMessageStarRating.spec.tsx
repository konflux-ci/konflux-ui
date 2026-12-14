import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatMessageStarRating } from '~/components/AIChat/feedback/AIChatMessageStarRating';

describe('AIChatMessageStarRating', () => {
  it('selects a star rating and clears when the same star is clicked again', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    const { rerender } = render(
      <AIChatMessageStarRating messageId="m1" value={null} onChange={onChange} />,
    );

    await user.click(screen.getByRole('button', { name: '4 stars' }));
    expect(onChange).toHaveBeenCalledWith(4);

    rerender(<AIChatMessageStarRating messageId="m1" value={4} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: '4 stars' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

import {
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';

describe('thumbs rating constants', () => {
  it('maps thumbs to the shared 1–5 analytics scale', () => {
    expect(THUMBS_UP_RATING).toBe(5);
    expect(THUMBS_DOWN_RATING).toBe(1);
  });
});

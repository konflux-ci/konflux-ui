import {
  buildThumbsMessageActions,
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';

describe('buildThumbsMessageActions', () => {
  it('toggles thumbs up and down ratings and supports clear', () => {
    const onToggle = jest.fn();
    const unset = buildThumbsMessageActions(null, onToggle) as {
      positive: { onClick: () => void; isClicked: boolean };
      negative: { onClick: () => void; isClicked: boolean };
    };

    expect(unset.positive.isClicked).toBe(false);
    expect(unset.negative.isClicked).toBe(false);

    unset.positive.onClick();
    expect(onToggle).toHaveBeenCalledWith(THUMBS_UP_RATING);

    const liked = buildThumbsMessageActions(THUMBS_UP_RATING, onToggle) as {
      positive: { onClick: () => void; isClicked: boolean };
      negative: { onClick: () => void; isClicked: boolean };
    };
    expect(liked.positive.isClicked).toBe(true);
    liked.positive.onClick();
    expect(onToggle).toHaveBeenCalledWith(null);

    liked.negative.onClick();
    expect(onToggle).toHaveBeenCalledWith(THUMBS_DOWN_RATING);

    const disliked = buildThumbsMessageActions(THUMBS_DOWN_RATING, onToggle) as {
      negative: { isClicked: boolean };
    };
    expect(disliked.negative.isClicked).toBe(true);
  });
});

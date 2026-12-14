import * as React from 'react';
import { Button, Flex, FlexItem } from '@patternfly/react-core';
import { OutlinedStarIcon } from '@patternfly/react-icons/dist/esm/icons/outlined-star-icon';
import { StarIcon } from '@patternfly/react-icons/dist/esm/icons/star-icon';

const STAR_COUNT = 5;

const STAR_HINTS = [
  'Very dissatisfied',
  'Dissatisfied',
  'Neutral',
  'Satisfied',
  'Very satisfied',
] as const;

type AIChatMessageStarRatingProps = {
  value: number | null;
  onChange: (rating: number) => void;
};

/**
 * Star rating for answer feedback. Hover previews fill through the pointed star
 * and shows that star's label only.
 */
export const AIChatMessageStarRating: React.FC<AIChatMessageStarRatingProps> = ({
  value,
  onChange,
}) => {
  const [hoveredStar, setHoveredStar] = React.useState<number | null>(null);
  const preview = hoveredStar ?? value;

  return (
    <div
      role="radiogroup"
      aria-label="Answer rating"
      className="ai-chat__star-group"
      data-test="ai-chat-star-rating"
      onMouseLeave={() => setHoveredStar(null)}
    >
      <Flex spaceItems={{ default: 'spaceItemsNone' }}>
        {Array.from({ length: STAR_COUNT }, (_, index) => {
          const star = index + 1;
          const filled = preview !== null && star <= preview;
          const hint = STAR_HINTS[index];
          const showLabel = hoveredStar === star;

          return (
            <FlexItem key={star}>
              <div
                className={
                  filled
                    ? 'ai-chat__star-option ai-chat__star-option--filled'
                    : 'ai-chat__star-option'
                }
              >
                <Button
                  variant="plain"
                  className={
                    filled
                      ? 'ai-chat__star-button ai-chat__star-button--filled'
                      : 'ai-chat__star-button'
                  }
                  aria-label={`${star} star${star === 1 ? '' : 's'}: ${hint}`}
                  aria-checked={value === star}
                  role="radio"
                  data-test={`ai-chat-star-${star}`}
                  onMouseEnter={() => setHoveredStar(star)}
                  onFocus={() => setHoveredStar(star)}
                  onBlur={() => setHoveredStar(null)}
                  onClick={() => onChange(star)}
                  icon={
                    filled ? (
                      <StarIcon className="ai-chat__star-icon" />
                    ) : (
                      <OutlinedStarIcon className="ai-chat__star-icon" />
                    )
                  }
                />
                <span
                  className={
                    showLabel
                      ? 'ai-chat__star-label'
                      : 'ai-chat__star-label ai-chat__star-label--hidden'
                  }
                  aria-hidden="true"
                >
                  {hint}
                </span>
              </div>
            </FlexItem>
          );
        })}
      </Flex>
    </div>
  );
};

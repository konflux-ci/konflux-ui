import * as React from 'react';
import { Button } from '@patternfly/react-core';
import { OutlinedStarIcon } from '@patternfly/react-icons/dist/esm/icons/outlined-star-icon';
import { StarIcon } from '@patternfly/react-icons/dist/esm/icons/star-icon';

const STAR_COUNT = 5;

type AIChatMessageStarRatingProps = {
  messageId: string;
  value: number | null;
  onChange: (rating: number | null) => void;
};

/**
 * 1–5 star rating for a completed assistant answer. Clicking the current rating clears it.
 */
export const AIChatMessageStarRating: React.FC<AIChatMessageStarRatingProps> = ({
  messageId,
  value,
  onChange,
}) => (
  <div
    className="pf-v6-u-mt-sm"
    role="group"
    aria-label="Rate this answer"
    data-test={`ai-chat-star-rating-${messageId}`}
  >
    {Array.from({ length: STAR_COUNT }, (_, index) => {
      const star = index + 1;
      const selected = value !== null && star <= value;

      return (
        <Button
          key={star}
          variant="plain"
          className="pf-v6-u-p-xs"
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          aria-pressed={value === star}
          data-test={`ai-chat-star-${star}`}
          onClick={() => onChange(value === star ? null : star)}
          icon={selected ? <StarIcon /> : <OutlinedStarIcon />}
        />
      );
    })}
  </div>
);

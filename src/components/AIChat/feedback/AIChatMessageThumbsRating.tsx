import * as React from 'react';
import { Button, Flex, FlexItem } from '@patternfly/react-core';
import { OutlinedThumbsDownIcon } from '@patternfly/react-icons/dist/esm/icons/outlined-thumbs-down-icon';
import { OutlinedThumbsUpIcon } from '@patternfly/react-icons/dist/esm/icons/outlined-thumbs-up-icon';
import { ThumbsDownIcon } from '@patternfly/react-icons/dist/esm/icons/thumbs-down-icon';
import { ThumbsUpIcon } from '@patternfly/react-icons/dist/esm/icons/thumbs-up-icon';
import {
  THUMBS_DOWN_RATING,
  THUMBS_UP_RATING,
} from '~/components/AIChat/feedback/thumbs-actions';

const THUMB_OPTIONS = [
  {
    rating: THUMBS_UP_RATING,
    label: 'Helpful',
    ariaLabel: 'Good response',
    testId: 'ai-chat-thumb-up',
    OutlineIcon: OutlinedThumbsUpIcon,
    FilledIcon: ThumbsUpIcon,
  },
  {
    rating: THUMBS_DOWN_RATING,
    label: 'Not helpful',
    ariaLabel: 'Bad response',
    testId: 'ai-chat-thumb-down',
    OutlineIcon: OutlinedThumbsDownIcon,
    FilledIcon: ThumbsDownIcon,
  },
] as const;

type AIChatMessageThumbsRatingProps = {
  value: number | null;
  onChange: (rating: number) => void;
};

/**
 * Thumbs up/down control for answer feedback. Hover shows that option's label.
 */
export const AIChatMessageThumbsRating: React.FC<AIChatMessageThumbsRatingProps> = ({
  value,
  onChange,
}) => {
  const [hoveredRating, setHoveredRating] = React.useState<number | null>(null);

  return (
    <div
      role="radiogroup"
      aria-label="Answer rating"
      className="ai-chat__thumb-group"
      data-test="ai-chat-thumb-rating"
      onMouseLeave={() => setHoveredRating(null)}
    >
      <Flex spaceItems={{ default: 'spaceItemsMd' }}>
        {THUMB_OPTIONS.map(({ rating, label, ariaLabel, testId, OutlineIcon, FilledIcon }) => {
          const selected = value === rating;
          const showLabel = hoveredRating === rating;
          const Icon = selected ? FilledIcon : OutlineIcon;

          return (
            <FlexItem key={rating}>
              <div
                className={
                  selected
                    ? 'ai-chat__thumb-option ai-chat__thumb-option--filled'
                    : 'ai-chat__thumb-option'
                }
              >
                <Button
                  variant="plain"
                  className={
                    selected
                      ? 'ai-chat__thumb-button ai-chat__thumb-button--filled'
                      : 'ai-chat__thumb-button'
                  }
                  aria-label={ariaLabel}
                  aria-checked={selected}
                  role="radio"
                  data-test={testId}
                  onMouseEnter={() => setHoveredRating(rating)}
                  onFocus={() => setHoveredRating(rating)}
                  onBlur={() => setHoveredRating(null)}
                  onClick={() => onChange(rating)}
                  icon={<Icon className="ai-chat__thumb-icon" />}
                />
                <span
                  className={
                    showLabel
                      ? 'ai-chat__thumb-label'
                      : 'ai-chat__thumb-label ai-chat__thumb-label--hidden'
                  }
                  aria-hidden="true"
                >
                  {label}
                </span>
              </div>
            </FlexItem>
          );
        })}
      </Flex>
    </div>
  );
};

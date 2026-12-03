import * as React from 'react';
import { Button, Icon, Tooltip } from '@patternfly/react-core';
import { CompressIcon } from '@patternfly/react-icons/dist/esm/icons/compress-icon';
import { ExpandIcon } from '@patternfly/react-icons/dist/esm/icons/expand-icon';
import {
  KONFLUX_AI_MAXIMIZE_ARIA_LABEL,
  KONFLUX_AI_MINIMIZE_ARIA_LABEL,
} from '~/components/AIChat/const';

type AIChatDisplayModeButtonProps = {
  isMaximized: boolean;
  onToggle: () => void;
};

/**
 * Reuses PatternFly Chatbot header action chrome (`pf-chatbot__menu` /
 * `pf-chatbot__button--toggle-menu`). Chatbot has no public display-mode
 * control; revisit if upstream adds one.
 */
export const AIChatDisplayModeButton: React.FC<AIChatDisplayModeButtonProps> = ({
  isMaximized,
  onToggle,
}) => {
  const label = isMaximized ? KONFLUX_AI_MINIMIZE_ARIA_LABEL : KONFLUX_AI_MAXIMIZE_ARIA_LABEL;

  return (
    <div className="pf-chatbot__menu">
      <Tooltip content={label} position="bottom" aria="none">
        <Button
          className="pf-chatbot__button--toggle-menu"
          variant="plain"
          onClick={onToggle}
          aria-label={label}
          aria-pressed={isMaximized}
          data-test="ai-chat-display-mode-toggle"
          icon={
            <Icon size="xl" isInline>
              {isMaximized ? <CompressIcon aria-hidden /> : <ExpandIcon aria-hidden />}
            </Icon>
          }
        />
      </Tooltip>
    </div>
  );
};

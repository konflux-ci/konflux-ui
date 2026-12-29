import * as React from 'react';
import { Icon, Tooltip } from '@patternfly/react-core';
import { CompressIcon } from '@patternfly/react-icons/dist/esm/icons/compress-icon';
import { ExpandIcon } from '@patternfly/react-icons/dist/esm/icons/expand-icon';
import AnalyticsButton from '~/components/AnalyticsButton/AnalyticsButton';

type AIChatDisplayModeButtonProps = {
  isMaximized: boolean;
  onToggle: () => void;
};

const DISPLAY_MODE = {
  maximized: {
    label: 'Minimize chat',
    announcement: 'Chat maximized',
    Icon: CompressIcon,
  },
  minimized: {
    label: 'Maximize chat',
    announcement: 'Chat minimized',
    Icon: ExpandIcon,
  },
} as const;

/**
 * Reuses PatternFly Chatbot header action chrome (`pf-chatbot__button--toggle-menu`).
 * Chatbot has no public display-mode control; revisit if upstream adds one.
 */
export const AIChatDisplayModeButton: React.FC<AIChatDisplayModeButtonProps> = ({
  isMaximized,
  onToggle,
}) => {
  const mode = isMaximized ? DISPLAY_MODE.maximized : DISPLAY_MODE.minimized;

  return (
    <>
      <div className="pf-v6-u-screen-reader" role="status">
        {mode.announcement}
      </div>
      <Tooltip content={mode.label} position="bottom" aria="none">
        <AnalyticsButton
          className="pf-chatbot__button--toggle-menu"
          variant="plain"
          onClick={onToggle}
          aria-label={mode.label}
          aria-pressed={isMaximized}
          data-test="ai-chat-display-mode-toggle"
          icon={
            <Icon size="xl" isInline>
              <mode.Icon aria-hidden />
            </Icon>
          }
        />
      </Tooltip>
    </>
  );
};

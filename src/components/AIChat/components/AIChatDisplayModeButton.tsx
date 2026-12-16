import * as React from 'react';
import { Icon, Tooltip } from '@patternfly/react-core';
import { CompressIcon } from '@patternfly/react-icons/dist/esm/icons/compress-icon';
import { ExpandIcon } from '@patternfly/react-icons/dist/esm/icons/expand-icon';
import AnalyticsButton from '~/components/AnalyticsButton/AnalyticsButton';

type AIChatDisplayModeButtonProps = {
  isMaximized: boolean;
  onToggle: () => void;
};

/**
 * Reuses PatternFly Chatbot header action chrome (`pf-chatbot__button--toggle-menu`).
 * Chatbot has no public display-mode control; revisit if upstream adds one.
 */
export const AIChatDisplayModeButton: React.FC<AIChatDisplayModeButtonProps> = ({
  isMaximized,
  onToggle,
}) => {
  const label = isMaximized ? 'Minimize chat' : 'Maximize chat';
  const [announcement, setAnnouncement] = React.useState('');
  const isFirstRender = React.useRef(true);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setAnnouncement(isMaximized ? 'Chat maximized' : 'Chat minimized');
  }, [isMaximized]);

  return (
    <>
      <div className="pf-v6-u-screen-reader" role="status">
        {announcement}
      </div>
      <Tooltip content={label} position="bottom" aria="none">
        <AnalyticsButton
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
    </>
  );
};

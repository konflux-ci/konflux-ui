import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { KONFLUX_AI_DEFAULT_DISPLAY_MODE } from '~/components/AIChat/const';

type UseAIChatPanelDisplayResult = {
  displayMode: ChatbotDisplayMode;
  isFullscreen: boolean;
  announcement: string;
  toggleDisplayMode: () => void;
  resetDisplayMode: () => void;
};

/**
 * Floating vs fullscreen panel mode and the live-region text that announces changes.
 *
 * @returns `displayMode` for PatternFly Chatbot. `announcement` updates when the
 * mode changes or when `resetDisplayMode` leaves fullscreen. `toggleDisplayMode`
 * flips fullscreen; `resetDisplayMode` forces the floating panel.
 */
export const useAIChatPanelDisplay = (): UseAIChatPanelDisplayResult => {
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState('');

  const resetDisplayMode = React.useCallback(() => {
    setIsFullscreen((wasFullscreen) => {
      if (wasFullscreen) {
        setAnnouncement('Chat minimized');
      }
      return false;
    });
  }, []);

  const toggleDisplayMode = React.useCallback(() => {
    setIsFullscreen((wasFullscreen) => {
      setAnnouncement(wasFullscreen ? 'Chat minimized' : 'Chat maximized');
      return !wasFullscreen;
    });
  }, []);

  return {
    displayMode: isFullscreen ? ChatbotDisplayMode.fullscreen : KONFLUX_AI_DEFAULT_DISPLAY_MODE,
    isFullscreen,
    announcement,
    toggleDisplayMode,
    resetDisplayMode,
  };
};

import * as React from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { useAIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { AIChatFooter } from '~/components/AIChat/components/AIChatFooter';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import { AIChatPanel } from '~/components/AIChat/components/AIChatPanel';
import { AIChatToggle } from '~/components/AIChat/components/AIChatToggle';
import { KONFLUX_AI_DEFAULT_DISPLAY_MODE } from '~/components/AIChat/const';
import {
  AI_CHAT_ESCAPE_HOTKEY_OPTIONS,
  hasOpenMenu,
  hasOpenModalDialog,
} from '~/components/AIChat/escape-key';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';
import { Portal } from '~/shared/components/Portal';
import { useToggle } from '~/shared/hooks/useToggle';

import '@patternfly/chatbot/dist/css/main.css';
import './AIChat.scss';

const AIChatDock: React.FC = () => {
  const [isVisible, toggle] = useToggle();
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState('');
  const displayMode = isFullscreen
    ? ChatbotDisplayMode.fullscreen
    : KONFLUX_AI_DEFAULT_DISPLAY_MODE;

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

  const session = useAIChatSession();
  const isHistoryEnabled = Boolean(session && !session.isInitializing && !session.initError);
  const { isDrawerOpen, setIsDrawerOpen, toggleRef, closeOnSuccess } = useHistoryDrawer(
    isHistoryEnabled && isVisible,
  );

  const hideChat = React.useCallback(() => {
    resetDisplayMode();
    if (isVisible) {
      toggle();
    }
  }, [isVisible, resetDisplayMode, toggle]);

  useHotkeys(
    'escape',
    (event) => {
      // Leave Escape for PatternFly modals / open conversation menus (bubble phase).
      if (!isVisible || hasOpenModalDialog() || hasOpenMenu()) {
        return;
      }

      event.preventDefault();

      if (isDrawerOpen) {
        event.stopImmediatePropagation();
        setIsDrawerOpen(false);
        window.requestAnimationFrame(() => toggleRef.current?.focus());
        return;
      }

      if (isFullscreen) {
        resetDisplayMode();
        return;
      }

      hideChat();
    },
    {
      ...AI_CHAT_ESCAPE_HOTKEY_OPTIONS,
      enabled: isVisible,
    },
    [hideChat, isDrawerOpen, isFullscreen, isVisible, resetDisplayMode, setIsDrawerOpen, toggleRef],
  );

  if (!session) return null;

  const handleToggle = () => {
    if (isVisible) {
      hideChat();
      return;
    }
    session.clearSendError();
    if (session.initError) {
      session.retryInit();
    }
    toggle();
  };

  return (
    <Portal>
      <aside aria-label="AI Chat" className="ai-chat" data-test="ai-chat-dock">
        <AIChatToggle isVisible={isVisible} onToggle={handleToggle} />
        <div className="pf-v6-u-screen-reader" role="status">
          {announcement}
        </div>
        <AIChatPanel isVisible={isVisible} displayMode={displayMode}>
          <AIChatHistoryDrawer
            isHistoryEnabled={isHistoryEnabled}
            isDrawerOpen={isDrawerOpen}
            setIsDrawerOpen={setIsDrawerOpen}
            historyToggleRef={toggleRef}
            closeOnSuccess={closeOnSuccess}
            displayMode={displayMode}
            onToggleDisplayMode={toggleDisplayMode}
            onCloseChat={hideChat}
          >
            <AIChatMessageList
              isInitializing={session.isInitializing}
              chatError={session.sendError ?? session.initError}
            />
            <AIChatFooter
              isSendDisabled={session.isSendDisabled}
              onSend={(message) => {
                void session.sendMessage(message);
              }}
            />
          </AIChatHistoryDrawer>
        </AIChatPanel>
      </aside>
    </Portal>
  );
};

export default AIChatDock;

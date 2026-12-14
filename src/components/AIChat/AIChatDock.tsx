import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { useAIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { AIChatFooter } from '~/components/AIChat/components/AIChatFooter';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import { AIChatPanel } from '~/components/AIChat/components/AIChatPanel';
import { AIChatToggle } from '~/components/AIChat/components/AIChatToggle';
import {
  AI_CHAT_ESCAPE_LISTENER_OPTIONS,
  hasOpenModalDialog,
  isUnhandledEscapeKey,
} from '~/components/AIChat/escape-key';
import { FeedbackActivityProvider } from '~/components/AIChat/feedback/feedback-activity';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';
import { useAIChatDisplayMode } from '~/components/AIChat/hooks/useAIChatDisplayMode';
import { Portal } from '~/shared/components/Portal';
import { useEventListener } from '~/shared/hooks/useEventListener';
import { useToggle } from '~/shared/hooks/useToggle';

import '@patternfly/chatbot/dist/css/main.css';
import './AIChat.scss';

const AIChatDock: React.FC = () => {
  const [isVisible, toggle] = useToggle();
  const { displayMode, announcement, resetDisplayMode, toggleDisplayMode } = useAIChatDisplayMode();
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

  useEventListener(
    'keydown',
    (event) => {
      if (!isUnhandledEscapeKey(event) || !isVisible || hasOpenModalDialog()) {
        return;
      }

      event.preventDefault();

      if (isDrawerOpen) {
        event.stopImmediatePropagation();
        setIsDrawerOpen(false);
        window.requestAnimationFrame(() => toggleRef.current?.focus());
        return;
      }

      if (displayMode === ChatbotDisplayMode.fullscreen) {
        resetDisplayMode();
        return;
      }

      hideChat();
    },
    window,
    AI_CHAT_ESCAPE_LISTENER_OPTIONS,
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
          <FeedbackActivityProvider>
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
                isChatVisible={isVisible}
                chatError={session.sendError ?? session.initError}
              />
              <AIChatFooter
                isSendDisabled={session.isSendDisabled}
                onSend={(message) => {
                  void session.sendMessage(message);
                }}
              />
            </AIChatHistoryDrawer>
          </FeedbackActivityProvider>
        </AIChatPanel>
      </aside>
    </Portal>
  );
};

export default AIChatDock;

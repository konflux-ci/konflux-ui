import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { useAIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { AIChatDisplayModeButton } from '~/components/AIChat/components/AIChatDisplayModeButton';
import { AIChatFooter } from '~/components/AIChat/components/AIChatFooter';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import { AIChatPanel } from '~/components/AIChat/components/AIChatPanel';
import { AIChatToggle } from '~/components/AIChat/components/AIChatToggle';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';
import { Portal } from '~/shared/components/Portal';
import { useToggle } from '~/shared/hooks/useToggle';

import '@patternfly/chatbot/dist/css/main.css';
import './AIChat.scss';

const AIChatDock: React.FC = () => {
  const [isVisible, toggle] = useToggle();
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const displayMode = isFullscreen ? ChatbotDisplayMode.fullscreen : ChatbotDisplayMode.default;
  const session = useAIChatSession();
  const isHistoryEnabled = Boolean(session && !session.isInitializing && !session.initError);
  const { isDrawerOpen, setIsDrawerOpen, toggleRef, closeOnSuccess } = useHistoryDrawer(
    isHistoryEnabled && isVisible,
  );

  const toggleDisplayMode = () => setIsFullscreen((wasFullscreen) => !wasFullscreen);

  const hideChat = () => {
    setIsFullscreen(false);
    if (isVisible) {
      toggle();
    }
  };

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
        <AIChatPanel isVisible={isVisible} displayMode={displayMode}>
          <AIChatHistoryDrawer
            isHistoryEnabled={isHistoryEnabled}
            isDrawerOpen={isDrawerOpen}
            setIsDrawerOpen={setIsDrawerOpen}
            historyToggleRef={toggleRef}
            closeOnSuccess={closeOnSuccess}
            displayMode={displayMode}
            headerActions={
              <AIChatDisplayModeButton isMaximized={isFullscreen} onToggle={toggleDisplayMode} />
            }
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

import * as React from 'react';
import { useAIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { AIChatFooter } from '~/components/AIChat/components/AIChatFooter';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import { AIChatPanel } from '~/components/AIChat/components/AIChatPanel';
import { AIChatToggle } from '~/components/AIChat/components/AIChatToggle';
import { KONFLUX_AI_CHAT_PORTAL_ID } from '~/components/AIChat/const';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useAIChatDisplayMode } from '~/components/AIChat/hooks/useAIChatDisplayMode';
import { Portal } from '~/shared/components/Portal';
import { useToggle } from '~/shared/hooks/useToggle';

import '@patternfly/chatbot/dist/css/main.css';
import './AIChat.scss';

const AIChatDock: React.FC = () => {
  const [isVisible, toggle] = useToggle();
  const { displayMode, announcement, resetDisplayMode, toggleDisplayMode } = useAIChatDisplayMode();
  const session = useAIChatSession();

  if (!session) return null;

  const hideChat = () => {
    resetDisplayMode();
    if (isVisible) {
      toggle();
    }
  };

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

  const isHistoryEnabled = !session.isInitializing && !session.initError;

  return (
    <Portal>
      <aside
        id={KONFLUX_AI_CHAT_PORTAL_ID}
        aria-label="AI Chat"
        className="ai-chat"
        data-test="ai-chat-dock"
      >
        <AIChatToggle isVisible={isVisible} onToggle={handleToggle} />
        <div className="pf-v6-u-screen-reader" role="status">
          {announcement}
        </div>
        <AIChatPanel isVisible={isVisible} displayMode={displayMode}>
          <AIChatHistoryDrawer
            isHistoryEnabled={isHistoryEnabled}
            isChatVisible={isVisible}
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

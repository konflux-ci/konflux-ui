import * as React from 'react';
import { useAIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { AIChatFooter } from '~/components/AIChat/components/AIChatFooter';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import { AIChatPanel } from '~/components/AIChat/components/AIChatPanel';
import { AIChatToggle } from '~/components/AIChat/components/AIChatToggle';
import { Portal } from '~/shared/components/Portal';
import { useToggle } from '~/shared/hooks/useToggle';

import '@patternfly/chatbot/dist/css/main.css';
import './AIChat.scss';

const AIChatDock: React.FC = () => {
  const [isVisible, toggle] = useToggle();
  const session = useAIChatSession();

  if (!session) return null;

  const handleToggle = () => {
    if (!isVisible) {
      session.clearSendError();
      if (session.initError) {
        session.retryInit();
      }
    }
    toggle();
  };

  return (
    <Portal>
      <aside aria-label="AI Chat" className="ai-chat" data-test="ai-chat-dock">
        <AIChatToggle isVisible={isVisible} onToggle={handleToggle} />
        <AIChatPanel isVisible={isVisible}>
          <AIChatHeader onClose={toggle} />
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
        </AIChatPanel>
      </aside>
    </Portal>
  );
};

export default AIChatDock;

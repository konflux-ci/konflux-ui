import * as React from 'react';
import ChatbotHeader, {
  ChatbotHeaderActions,
  ChatbotHeaderCloseButton,
  ChatbotHeaderMain,
  ChatbotHeaderMenu,
  ChatbotHeaderTitle,
} from '@patternfly/chatbot/dist/dynamic/ChatbotHeader';
import KonfluxLogo from '~/assets/konflux-logo.svg';

type AIChatHeaderProps = {
  onClose: () => void;
  isDrawerOpen: boolean;
  isHistoryEnabled: boolean;
  onToggleDrawer: () => void;
  historyToggleRef?: React.Ref<HTMLButtonElement>;
  actions?: React.ReactNode;
};

export const AIChatHeader: React.FC<AIChatHeaderProps> = ({
  onClose,
  isDrawerOpen,
  isHistoryEnabled,
  onToggleDrawer,
  historyToggleRef,
  actions,
}) => (
  <ChatbotHeader>
    <ChatbotHeaderMain>
      {isHistoryEnabled ? (
        <ChatbotHeaderMenu
          ref={historyToggleRef}
          aria-expanded={isDrawerOpen}
          onMenuToggle={onToggleDrawer}
        />
      ) : null}
      <ChatbotHeaderTitle>
        <KonfluxLogo
          aria-label="Konflux"
          className="ai-chat__brand pf-v6-u-flex-shrink-0"
          height={36}
        />
      </ChatbotHeaderTitle>
    </ChatbotHeaderMain>
    <ChatbotHeaderActions>
      {actions}
      <ChatbotHeaderCloseButton onClick={onClose} />
    </ChatbotHeaderActions>
  </ChatbotHeader>
);

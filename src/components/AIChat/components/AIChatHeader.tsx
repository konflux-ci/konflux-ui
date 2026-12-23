import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import ChatbotHeader, {
  ChatbotHeaderActions,
  ChatbotHeaderCloseButton,
  ChatbotHeaderMain,
  ChatbotHeaderMenu,
  ChatbotHeaderTitle,
} from '@patternfly/chatbot/dist/dynamic/ChatbotHeader';
import KonfluxLogo from '~/assets/konflux-logo.svg';
import { AIChatDisplayModeButton } from '~/components/AIChat/components/AIChatDisplayModeButton';

type AIChatHeaderProps = {
  onClose: () => void;
  isDrawerOpen: boolean;
  isHistoryEnabled: boolean;
  onToggleDrawer: () => void;
  historyToggleRef?: React.Ref<HTMLButtonElement>;
  displayMode: ChatbotDisplayMode;
  onToggleDisplayMode: () => void;
};

export const AIChatHeader: React.FC<AIChatHeaderProps> = ({
  onClose,
  isDrawerOpen,
  isHistoryEnabled,
  onToggleDrawer,
  historyToggleRef,
  displayMode,
  onToggleDisplayMode,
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
      <AIChatDisplayModeButton
        isMaximized={displayMode === ChatbotDisplayMode.fullscreen}
        onToggle={onToggleDisplayMode}
      />
      <ChatbotHeaderCloseButton onClick={onClose} />
    </ChatbotHeaderActions>
  </ChatbotHeader>
);

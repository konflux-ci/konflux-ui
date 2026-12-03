import * as React from 'react';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotConversationHistoryNav from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { Button, SearchInput } from '@patternfly/react-core';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';
import {
  KONFLUX_AI_DISPLAY_MODE,
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER,
} from '~/components/AIChat/const';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';

type AIChatHistoryDrawerProps = {
  isHistoryEnabled: boolean;
  isChatVisible: boolean;
  onCloseChat: () => void;
  children: React.ReactNode;
};

export const AIChatHistoryDrawer: React.FC<AIChatHistoryDrawerProps> = ({
  isHistoryEnabled,
  isChatVisible,
  onCloseChat,
  children,
}) => {
  const drawer = useHistoryDrawer({ isHistoryEnabled, isChatVisible });

  return (
    <ChatbotConversationHistoryNav
      displayMode={KONFLUX_AI_DISPLAY_MODE}
      onDrawerToggle={drawer.handleToggleDrawer}
      isDrawerOpen={drawer.isDrawerOpen}
      setIsDrawerOpen={drawer.setIsDrawerOpen}
      activeItemId={drawer.activeConversationId ?? undefined}
      onSelectActiveItem={(event, itemId) => {
        void drawer.handleSelectConversation(event, itemId);
      }}
      conversations={drawer.visibleItems}
      isLoading={drawer.isLoading}
      errorState={drawer.listErrorState}
      onNewChat={
        drawer.isCommandDisabled
          ? undefined
          : () => {
              void drawer.handleNewChat();
            }
      }
      searchToolbar={
        <>
          {drawer.commandError ? (
            <ChatbotAlert
              variant="danger"
              title={KONFLUX_AI_ERROR_TITLE}
              onClose={drawer.clearCommandError}
              isInline
            >
              {drawer.commandError}
            </ChatbotAlert>
          ) : null}
          <SearchInput
            value={drawer.searchValue}
            onChange={(_event, value) => drawer.setSearchValue(value)}
            placeholder={KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER}
            aria-label={KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER}
          />
        </>
      }
      noResultsState={drawer.noResultsState}
      drawerContent={
        <>
          <AIChatHeader
            historyToggleRef={drawer.historyToggleRef}
            isDrawerOpen={drawer.isDrawerOpen}
            isHistoryEnabled={isHistoryEnabled}
            onToggleDrawer={drawer.handleToggleDrawer}
            onClose={onCloseChat}
          />
          {drawer.showRecoveryAffordance ? (
            <ChatbotAlert variant="danger" title={KONFLUX_AI_ERROR_TITLE} isInline>
              The selected conversation could not be verified.
              <Button variant="link" isInline onClick={drawer.requestHistoryOpen}>
                Reopen history
              </Button>
            </ChatbotAlert>
          ) : null}
          {children}
        </>
      }
    />
  );
};

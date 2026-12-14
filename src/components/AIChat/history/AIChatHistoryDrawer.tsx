import * as React from 'react';
import type { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotConversationHistoryNav from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { SearchInput } from '@patternfly/react-core';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER,
} from '~/components/AIChat/const';
import { ConversationMenu } from './ConversationMenu';
import { getHistoryEmptyState } from './history-items';
import { useConversationList } from './useConversationList';
import { useConversationNavigation } from './useConversationNavigation';
import { useHistorySearch } from './useHistorySearch';

/** PF panel focus-trap clickOutsideDeactivates can deliver clicks to the chat Close control. */
const HISTORY_PANEL_CONTENT_PROPS = { focusTrap: { enabled: false } };

type AIChatHistoryDrawerProps = {
  isHistoryEnabled: boolean;
  isDrawerOpen: boolean;
  setIsDrawerOpen: (isOpen: boolean) => void;
  historyToggleRef: React.Ref<HTMLButtonElement>;
  closeOnSuccess: (command: Promise<{ ok: boolean }>) => Promise<void>;
  displayMode: ChatbotDisplayMode;
  onToggleDisplayMode: () => void;
  onCloseChat: () => void;
  children: React.ReactNode;
};

export const AIChatHistoryDrawer: React.FC<AIChatHistoryDrawerProps> = ({
  isHistoryEnabled,
  isDrawerOpen,
  setIsDrawerOpen,
  historyToggleRef,
  closeOnSuccess,
  displayMode,
  onToggleDisplayMode,
  onCloseChat,
  children,
}) => {
  const { records, isLoading, listError, refresh } = useConversationList();
  const navigation = useConversationNavigation();
  const search = useHistorySearch(records);
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isDrawerOpen) void refresh();
  }, [isDrawerOpen, refresh]);

  const toggleDrawer = () => setIsDrawerOpen(!isDrawerOpen);
  const handleClose = () => {
    if (isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    onCloseChat();
  };
  const handleSaved = React.useCallback(async () => {
    await refresh();
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }, [refresh]);

  const rows = React.useMemo(
    () =>
      search.matches.map(({ id, text }) => ({
        id,
        text,
        label: `${text} options`,
        menuItems: <ConversationMenu id={id} text={text} onSaved={() => void handleSaved()} />,
      })),
    [search.matches, handleSaved],
  );
  return (
    <ChatbotConversationHistoryNav
      displayMode={displayMode}
      onDrawerToggle={toggleDrawer}
      isDrawerOpen={isDrawerOpen}
      setIsDrawerOpen={setIsDrawerOpen}
      drawerPanelContentProps={HISTORY_PANEL_CONTENT_PROPS}
      activeItemId={navigation.activeConversationId ?? undefined}
      onSelectActiveItem={(_event, itemId) => {
        if (itemId !== undefined && !navigation.isCommandDisabled)
          void closeOnSuccess(navigation.selectConversation(String(itemId)));
      }}
      conversations={rows}
      isLoading={isLoading}
      errorState={
        listError
          ? {
              titleText: KONFLUX_AI_ERROR_TITLE,
              bodyText: listError,
              hasButton: true,
              buttonText: 'Retry loading conversations',
              onClick: refresh,
            }
          : undefined
      }
      onNewChat={
        navigation.isCommandDisabled
          ? undefined
          : () => {
              void closeOnSuccess(navigation.startNewChat());
            }
      }
      searchToolbar={
        <>
          {navigation.commandError ? (
            <ChatbotAlert
              variant="danger"
              title={KONFLUX_AI_ERROR_TITLE}
              onClose={navigation.clearCommandError}
              isInline
            >
              {navigation.commandError}
            </ChatbotAlert>
          ) : null}
          <SearchInput
            ref={searchRef}
            value={search.value}
            onChange={(_event, value) => search.setValue(value)}
            placeholder={KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER}
            aria-label={KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER}
          />
        </>
      }
      noResultsState={getHistoryEmptyState(
        search.value,
        rows.length,
        Boolean(isLoading || listError || navigation.commandError),
      )}
      drawerContent={
        <>
          <AIChatHeader
            historyToggleRef={historyToggleRef}
            isDrawerOpen={isDrawerOpen}
            isHistoryEnabled={isHistoryEnabled}
            displayMode={displayMode}
            onToggleDrawer={toggleDrawer}
            onToggleDisplayMode={onToggleDisplayMode}
            onClose={handleClose}
          />
          {children}
        </>
      }
    />
  );
};

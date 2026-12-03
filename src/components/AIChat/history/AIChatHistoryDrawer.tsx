import * as React from 'react';
import ChatbotAlert from '@patternfly/chatbot/dist/dynamic/ChatbotAlert';
import ChatbotConversationHistoryNav from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import type { Conversation } from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { Button } from '@patternfly/react-core';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import { AIChatHeader } from '~/components/AIChat/components/AIChatHeader';
import {
  KONFLUX_AI_DISPLAY_MODE,
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_HISTORY_EMPTY_BODY,
  KONFLUX_AI_HISTORY_EMPTY_TITLE,
  KONFLUX_AI_HISTORY_NO_RESULTS_BODY,
  KONFLUX_AI_HISTORY_NO_RESULTS_TITLE,
  KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER,
} from '~/components/AIChat/const';
import {
  filterHistoryConversationItems,
  toHistoryConversationItems,
} from '~/components/AIChat/history/history-items';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';

type AIChatHistoryDrawerProps = {
  isHistoryEnabled: boolean;
  isChatVisible: boolean;
  onCloseChat: () => void;
  children: React.ReactNode;
};

const emptyHistoryState = {
  titleText: KONFLUX_AI_HISTORY_EMPTY_TITLE,
  bodyText: KONFLUX_AI_HISTORY_EMPTY_BODY,
};

const noSearchResultsState = {
  titleText: KONFLUX_AI_HISTORY_NO_RESULTS_TITLE,
  bodyText: KONFLUX_AI_HISTORY_NO_RESULTS_BODY,
};

const resolveNoResultsState = ({
  hasNoSearchResults,
  isLoading,
  hasDrawerFeedback,
  historyItems,
}: {
  hasNoSearchResults: boolean;
  isLoading: boolean;
  hasDrawerFeedback: boolean;
  historyItems: Conversation[];
}) => {
  if (hasNoSearchResults) {
    return noSearchResultsState;
  }
  if (!isLoading && !hasDrawerFeedback && historyItems.length === 0) {
    return emptyHistoryState;
  }
  return undefined;
};

export const AIChatHistoryDrawer: React.FC<AIChatHistoryDrawerProps> = ({
  isHistoryEnabled,
  isChatVisible,
  onCloseChat,
  children,
}) => {
  const { historyOpenRequestId, requestHistoryOpen, unverifiedConversationId } = useAIChatRuntime();
  const list = useConversationList();
  const navigation = useConversationNavigation();
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [searchValue, setSearchValue] = React.useState('');
  const historyToggleRef = React.useRef<HTMLButtonElement>(null);
  const openGenerationRef = React.useRef(0);
  const handledOpenRequestRef = React.useRef(0);

  const historyItems = React.useMemo(
    () => toHistoryConversationItems(list.records),
    [list.records],
  );
  const visibleItems = React.useMemo(
    () => filterHistoryConversationItems(historyItems, searchValue),
    [historyItems, searchValue],
  );
  const hasNoSearchResults = Boolean(searchValue.trim()) && visibleItems.length === 0;
  const showRecoveryAffordance = Boolean(unverifiedConversationId) && !isDrawerOpen;

  const closeDrawerAndFocusToggle = React.useCallback(() => {
    setIsDrawerOpen(false);
    window.requestAnimationFrame(() => {
      historyToggleRef.current?.focus();
    });
  }, []);

  const refreshList = list.refresh;
  const { selectConversation, startNewChat, isCommandDisabled, clearCommandError, commandError } =
    navigation;

  const openDrawer = React.useCallback(() => {
    if (!isHistoryEnabled) {
      return;
    }
    openGenerationRef.current += 1;
    setIsDrawerOpen(true);
    void refreshList();
  }, [isHistoryEnabled, refreshList]);

  const handleToggleDrawer = React.useCallback(() => {
    if (isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    openDrawer();
  }, [isDrawerOpen, openDrawer]);

  React.useEffect(() => {
    if ((!isHistoryEnabled || !isChatVisible) && isDrawerOpen) {
      setIsDrawerOpen(false);
    }
  }, [isChatVisible, isDrawerOpen, isHistoryEnabled]);

  React.useEffect(() => {
    if (
      historyOpenRequestId === 0 ||
      historyOpenRequestId === handledOpenRequestRef.current ||
      !isHistoryEnabled
    ) {
      return;
    }
    handledOpenRequestRef.current = historyOpenRequestId;
    openDrawer();
  }, [historyOpenRequestId, isHistoryEnabled, openDrawer]);

  const handleSelectConversation = React.useCallback(
    async (_event?: React.MouseEvent, conversationId?: string | number) => {
      if (conversationId === undefined || isCommandDisabled) {
        return;
      }
      const openGeneration = openGenerationRef.current;
      const result = await selectConversation(String(conversationId));
      if (result.ok && openGeneration === openGenerationRef.current) {
        closeDrawerAndFocusToggle();
      }
    },
    [closeDrawerAndFocusToggle, isCommandDisabled, selectConversation],
  );

  const handleNewChat = React.useCallback(async () => {
    if (isCommandDisabled) {
      return;
    }
    const openGeneration = openGenerationRef.current;
    const result = await startNewChat();
    if (result.ok && openGeneration === openGenerationRef.current) {
      closeDrawerAndFocusToggle();
    }
  }, [closeDrawerAndFocusToggle, isCommandDisabled, startNewChat]);

  return (
    <ChatbotConversationHistoryNav
      displayMode={KONFLUX_AI_DISPLAY_MODE}
      onDrawerToggle={handleToggleDrawer}
      isDrawerOpen={isDrawerOpen}
      setIsDrawerOpen={setIsDrawerOpen}
      activeItemId={navigation.activeConversationId ?? undefined}
      onSelectActiveItem={(event, itemId) => {
        void handleSelectConversation(event, itemId);
      }}
      conversations={visibleItems}
      isLoading={list.isLoading}
      errorState={
        list.listError
          ? {
              titleText: KONFLUX_AI_ERROR_TITLE,
              bodyText: list.listError,
              hasButton: true,
              buttonText: 'Retry loading conversations',
              onClick: () => {
                void refreshList();
              },
            }
          : undefined
      }
      onNewChat={
        isCommandDisabled
          ? undefined
          : () => {
              void handleNewChat();
            }
      }
      handleTextInputChange={setSearchValue}
      searchInputProps={{ value: searchValue }}
      searchInputPlaceholder={KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER}
      noResultsState={resolveNoResultsState({
        hasNoSearchResults,
        isLoading: list.isLoading,
        hasDrawerFeedback: Boolean(list.listError || commandError),
        historyItems,
      })}
      drawerContent={
        <>
          <AIChatHeader
            historyToggleRef={historyToggleRef}
            isDrawerOpen={isDrawerOpen}
            isHistoryEnabled={isHistoryEnabled}
            onToggleDrawer={handleToggleDrawer}
            onClose={onCloseChat}
          />
          {isDrawerOpen && commandError ? (
            <ChatbotAlert
              variant="danger"
              title={KONFLUX_AI_ERROR_TITLE}
              onClose={clearCommandError}
              isInline
            >
              {commandError}
            </ChatbotAlert>
          ) : null}
          {showRecoveryAffordance ? (
            <ChatbotAlert variant="danger" title={KONFLUX_AI_ERROR_TITLE} isInline>
              The selected conversation could not be verified.
              <Button variant="link" isInline onClick={requestHistoryOpen}>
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

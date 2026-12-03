import * as React from 'react';
import type { Conversation } from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_HISTORY_EMPTY_BODY,
  KONFLUX_AI_HISTORY_EMPTY_TITLE,
  KONFLUX_AI_HISTORY_NO_RESULTS_BODY,
  KONFLUX_AI_HISTORY_NO_RESULTS_TITLE,
} from '~/components/AIChat/const';
import {
  filterHistoryConversationItems,
  toHistoryConversationItems,
} from '~/components/AIChat/history/history-items';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { useConversationMutations } from '~/components/AIChat/history/useConversationMutations';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';

type HistoryEmptyState = {
  titleText: string;
  bodyText: string;
  hasButton?: boolean;
  buttonText?: string;
  onClick?: () => void;
};

const emptyHistoryState: HistoryEmptyState = {
  titleText: KONFLUX_AI_HISTORY_EMPTY_TITLE,
  bodyText: KONFLUX_AI_HISTORY_EMPTY_BODY,
};

const noSearchResultsState: HistoryEmptyState = {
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
}): HistoryEmptyState | undefined => {
  if (hasNoSearchResults) {
    return noSearchResultsState;
  }
  if (!isLoading && !hasDrawerFeedback && historyItems.length === 0) {
    return emptyHistoryState;
  }
  return undefined;
};

type UseHistoryDrawerArgs = {
  isHistoryEnabled: boolean;
  isChatVisible: boolean;
};

/**
 * Owns history drawer open/search state and wires list + navigation into view props.
 */
export const useHistoryDrawer = ({ isHistoryEnabled, isChatVisible }: UseHistoryDrawerArgs) => {
  const { historyOpenRequestId, requestHistoryOpen, unverifiedConversationId } = useAIChatRuntime();
  const list = useConversationList();
  const navigation = useConversationNavigation();
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [searchValue, setSearchValue] = React.useState('');
  const historyToggleRef = React.useRef<HTMLButtonElement>(null);
  const openGenerationRef = React.useRef(0);
  const handledOpenRequestRef = React.useRef(0);

  const refreshList = list.refresh;
  const { selectConversation, startNewChat, isCommandDisabled, clearCommandError, commandError } =
    navigation;
  const mutations = useConversationMutations({
    activeConversationId: navigation.activeConversationId,
    refreshConversations: refreshList,
    startNewChat,
  });

  const historyItems = React.useMemo(
    () => toHistoryConversationItems(list.records),
    [list.records],
  );
  const visibleItems = React.useMemo(
    () =>
      mutations.attachMenuActions(filterHistoryConversationItems(historyItems, searchValue)),
    [historyItems, mutations, searchValue],
  );

  const closeDrawerAndFocusToggle = React.useCallback(() => {
    setIsDrawerOpen(false);
    window.requestAnimationFrame(() => {
      historyToggleRef.current?.focus();
    });
  }, []);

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

  const hasNoSearchResults = Boolean(searchValue.trim()) && visibleItems.length === 0;

  return React.useMemo(
    () => ({
      isDrawerOpen,
      setIsDrawerOpen,
      historyToggleRef,
      visibleItems,
      isLoading: list.isLoading,
      listErrorState: list.listError
        ? {
            titleText: KONFLUX_AI_ERROR_TITLE,
            bodyText: list.listError,
            hasButton: true,
            buttonText: 'Retry loading conversations',
            onClick: () => {
              void refreshList();
            },
          }
        : undefined,
      commandError,
      clearCommandError,
      activeConversationId: navigation.activeConversationId,
      isCommandDisabled,
      searchValue,
      setSearchValue,
      noResultsState: resolveNoResultsState({
        hasNoSearchResults,
        isLoading: list.isLoading,
        hasDrawerFeedback: Boolean(list.listError || commandError),
        historyItems,
      }),
      showRecoveryAffordance: Boolean(unverifiedConversationId) && !isDrawerOpen,
      requestHistoryOpen,
      handleToggleDrawer,
      handleSelectConversation,
      handleNewChat,
    }),
    [
      clearCommandError,
      commandError,
      handleNewChat,
      handleSelectConversation,
      handleToggleDrawer,
      hasNoSearchResults,
      historyItems,
      isCommandDisabled,
      isDrawerOpen,
      list.isLoading,
      list.listError,
      navigation.activeConversationId,
      refreshList,
      requestHistoryOpen,
      searchValue,
      unverifiedConversationId,
      visibleItems,
    ],
  );
};

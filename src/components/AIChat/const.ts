import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';

export const KONFLUX_AI_DEFAULT_DISPLAY_MODE = ChatbotDisplayMode.default;

export const KONFLUX_AI_FOOTNOTE = 'Always review AI-generated content before use.';

export const KONFLUX_AI_WELCOME_TITLE = 'Hello';

export const KONFLUX_AI_WELCOME_DESCRIPTION =
  'How can I help you with your Konflux workspace today?';

export const KONFLUX_AI_MESSAGE_PLACEHOLDER = 'Ask about your Konflux resources...';

export const KONFLUX_AI_ERROR_TITLE = 'Konflux AI is unavailable';

export const KONFLUX_AI_TOGGLE_TOOLTIP = 'Konflux AI assistant';

export const KONFLUX_AI_TOGGLE_BUTTON_LABEL = 'Open Konflux AI assistant';

export const KONFLUX_AI_MAXIMIZE_ARIA_LABEL = 'Maximize chat';
export const KONFLUX_AI_MINIMIZE_ARIA_LABEL = 'Minimize chat';
export const KONFLUX_AI_MAXIMIZED_ANNOUNCEMENT = 'Chat maximized';
export const KONFLUX_AI_MINIMIZED_ANNOUNCEMENT = 'Chat minimized';

export const KONFLUX_AI_HISTORY_SEARCH_PLACEHOLDER = 'Search conversations';

export const KONFLUX_AI_HISTORY_NO_RESULTS_TITLE = 'No results found';

export const KONFLUX_AI_HISTORY_NO_RESULTS_BODY = 'Try a different search term.';

export const KONFLUX_AI_HISTORY_EMPTY_TITLE = 'No conversations yet';

export const KONFLUX_AI_HISTORY_EMPTY_BODY = 'Start a new chat to begin.';

export const KONFLUX_AI_HISTORY_SELECT_RECOVERY =
  'Try refreshing the list, selecting another conversation, or starting a new chat.';

export const KONFLUX_AI_HISTORY_BUSY =
  'Another conversation change is already in progress.';

export const KONFLUX_AI_CHAT_PORTAL_ID = 'konflux-ai-chat';

/** Append rename/delete modals into the chat landmark so their z-index overrides apply. */
export const getAIChatPortalContainer = (): HTMLElement =>
  document.getElementById(KONFLUX_AI_CHAT_PORTAL_ID) ?? document.body;

/** Lightspeed API limit for topic summary. */
export const KONFLUX_AI_MAX_TOPIC_SUMMARY_LENGTH = 1000;

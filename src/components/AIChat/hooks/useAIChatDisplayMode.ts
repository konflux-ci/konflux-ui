import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import {
  KONFLUX_AI_DEFAULT_DISPLAY_MODE,
  KONFLUX_AI_MAXIMIZED_ANNOUNCEMENT,
  KONFLUX_AI_MINIMIZED_ANNOUNCEMENT,
} from '~/components/AIChat/const';

type DisplayModeState = {
  displayMode: ChatbotDisplayMode;
  announcement: string;
};

type DisplayModeAction = { type: 'reset' } | { type: 'toggle' };

const initialState: DisplayModeState = {
  displayMode: KONFLUX_AI_DEFAULT_DISPLAY_MODE,
  announcement: '',
};

const withDisplayMode = (
  state: DisplayModeState,
  displayMode: ChatbotDisplayMode,
): DisplayModeState => {
  if (state.displayMode === displayMode) {
    return state;
  }

  return {
    displayMode,
    announcement:
      displayMode === ChatbotDisplayMode.fullscreen
        ? KONFLUX_AI_MAXIMIZED_ANNOUNCEMENT
        : KONFLUX_AI_MINIMIZED_ANNOUNCEMENT,
  };
};

const displayModeReducer = (
  state: DisplayModeState,
  action: DisplayModeAction,
): DisplayModeState => {
  if (action.type === 'reset') {
    return withDisplayMode(state, KONFLUX_AI_DEFAULT_DISPLAY_MODE);
  }

  return withDisplayMode(
    state,
    state.displayMode === ChatbotDisplayMode.fullscreen
      ? KONFLUX_AI_DEFAULT_DISPLAY_MODE
      : ChatbotDisplayMode.fullscreen,
  );
};

/**
 * Owns floating vs fullscreen chat layout and the matching screen-reader announcement.
 *
 * @returns Current `displayMode`, the latest `announcement` text, and commands to toggle
 * or reset back to the floating panel.
 */
export const useAIChatDisplayMode = () => {
  const [{ displayMode, announcement }, dispatch] = React.useReducer(
    displayModeReducer,
    initialState,
  );

  return {
    displayMode,
    announcement,
    resetDisplayMode: () => {
      dispatch({ type: 'reset' });
    },
    toggleDisplayMode: () => {
      dispatch({ type: 'toggle' });
    },
  };
};

import * as React from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import {
  AI_CHAT_ESCAPE_HOTKEY_OPTIONS,
  hasOpenMenu,
  hasOpenModalDialog,
} from '~/components/AIChat/escape-key';

type UseAIChatEscapeHotkeyArgs = {
  isVisible: boolean;
  isDrawerOpen: boolean;
  isFullscreen: boolean;
  setIsDrawerOpen: (isOpen: boolean) => void;
  toggleRef: React.RefObject<HTMLButtonElement | null>;
  resetDisplayMode: () => void;
  hideChat: () => void;
};

/**
 * Escape closes nested UI first: history drawer, then fullscreen, then the chat.
 * Leaves Escape for PatternFly modals and open conversation menus (bubble phase).
 *
 * @param args.isVisible - When false, the hotkey is disabled.
 * @param args.isDrawerOpen - Closes the history drawer and restores focus to the toggle.
 * @param args.isFullscreen - Leaves fullscreen before hiding the chat.
 * @param args.setIsDrawerOpen - Closes the history drawer.
 * @param args.toggleRef - History toggle to focus after closing the drawer.
 * @param args.resetDisplayMode - Returns the panel to the floating display mode.
 * @param args.hideChat - Hides the chat after drawer and fullscreen are clear.
 */
export const useAIChatEscapeHotkey = ({
  isVisible,
  isDrawerOpen,
  isFullscreen,
  setIsDrawerOpen,
  toggleRef,
  resetDisplayMode,
  hideChat,
}: UseAIChatEscapeHotkeyArgs): void => {
  useHotkeys(
    'escape',
    (event) => {
      if (!isVisible || hasOpenModalDialog() || hasOpenMenu()) {
        return;
      }

      event.preventDefault();

      if (isDrawerOpen) {
        event.stopImmediatePropagation();
        setIsDrawerOpen(false);
        window.requestAnimationFrame(() => toggleRef.current?.focus());
        return;
      }

      if (isFullscreen) {
        resetDisplayMode();
        return;
      }

      hideChat();
    },
    {
      ...AI_CHAT_ESCAPE_HOTKEY_OPTIONS,
      enabled: isVisible,
    },
    [hideChat, isDrawerOpen, isFullscreen, isVisible, resetDisplayMode, setIsDrawerOpen, toggleRef],
  );
};

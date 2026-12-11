import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { act, renderHook } from '@testing-library/react';
import {
  KONFLUX_AI_DEFAULT_DISPLAY_MODE,
  KONFLUX_AI_MAXIMIZED_ANNOUNCEMENT,
  KONFLUX_AI_MINIMIZED_ANNOUNCEMENT,
} from '~/components/AIChat/const';
import { useAIChatDisplayMode } from '~/components/AIChat/hooks/useAIChatDisplayMode';

describe('useAIChatDisplayMode', () => {
  it('starts in the default floating panel with no announcement', () => {
    const { result } = renderHook(() => useAIChatDisplayMode());

    expect(result.current.displayMode).toBe(KONFLUX_AI_DEFAULT_DISPLAY_MODE);
    expect(result.current.announcement).toBe('');
  });

  it('toggles fullscreen and announces the change', () => {
    const { result } = renderHook(() => useAIChatDisplayMode());

    act(() => {
      result.current.toggleDisplayMode();
    });

    expect(result.current.displayMode).toBe(ChatbotDisplayMode.fullscreen);
    expect(result.current.announcement).toBe(KONFLUX_AI_MAXIMIZED_ANNOUNCEMENT);

    act(() => {
      result.current.toggleDisplayMode();
    });

    expect(result.current.displayMode).toBe(ChatbotDisplayMode.default);
    expect(result.current.announcement).toBe(KONFLUX_AI_MINIMIZED_ANNOUNCEMENT);
  });

  it('resets to the floating panel and announces only when leaving fullscreen', () => {
    const { result } = renderHook(() => useAIChatDisplayMode());

    act(() => {
      result.current.resetDisplayMode();
    });

    expect(result.current.displayMode).toBe(KONFLUX_AI_DEFAULT_DISPLAY_MODE);
    expect(result.current.announcement).toBe('');

    act(() => {
      result.current.toggleDisplayMode();
    });
    act(() => {
      result.current.resetDisplayMode();
    });

    expect(result.current.displayMode).toBe(ChatbotDisplayMode.default);
    expect(result.current.announcement).toBe(KONFLUX_AI_MINIMIZED_ANNOUNCEMENT);
  });
});

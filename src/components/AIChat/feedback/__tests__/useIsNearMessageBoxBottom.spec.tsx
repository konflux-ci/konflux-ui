import { act, renderHook } from '@testing-library/react';
import { useIsNearMessageBoxBottom } from '~/components/AIChat/feedback/useIsNearMessageBoxBottom';

describe('useIsNearMessageBoxBottom', () => {
  const mountMessageBox = (scroll: {
    scrollTop: number;
    clientHeight: number;
    scrollHeight: number;
  }) => {
    const sentinel = document.createElement('div');
    const messageBox = document.createElement('div');
    messageBox.className = 'pf-chatbot__messagebox';
    Object.defineProperties(messageBox, {
      scrollTop: {
        configurable: true,
        get: () => scroll.scrollTop,
        set: (value: number) => {
          scroll.scrollTop = value;
        },
      },
      clientHeight: { configurable: true, get: () => scroll.clientHeight },
      scrollHeight: { configurable: true, get: () => scroll.scrollHeight },
    });
    messageBox.appendChild(sentinel);
    document.body.appendChild(messageBox);
    return { sentinel, messageBox, scroll };
  };

  it('updates when the message box is scrolled away from and back to the bottom', () => {
    const { sentinel, messageBox, scroll } = mountMessageBox({
      scrollTop: 400,
      clientHeight: 300,
      scrollHeight: 700,
    });
    const sentinelRef = { current: sentinel };

    const { result } = renderHook(() => useIsNearMessageBoxBottom(sentinelRef, 1));
    expect(result.current).toBe(true);

    act(() => {
      scroll.scrollTop = 0;
      messageBox.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(false);

    act(() => {
      scroll.scrollTop = 400;
      messageBox.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(true);

    document.body.removeChild(messageBox);
  });

  it('notifies scroll activity when the message box is scrolled', () => {
    const onScrollActivity = jest.fn();
    const { sentinel, messageBox, scroll } = mountMessageBox({
      scrollTop: 400,
      clientHeight: 300,
      scrollHeight: 700,
    });
    const sentinelRef = { current: sentinel };

    renderHook(() => useIsNearMessageBoxBottom(sentinelRef, 1, true, onScrollActivity));

    act(() => {
      scroll.scrollTop = 0;
      messageBox.dispatchEvent(new Event('scroll'));
    });
    expect(onScrollActivity).toHaveBeenCalled();

    document.body.removeChild(messageBox);
  });

  it('treats a closed chat as near bottom and ignores further scroll events', () => {
    const { sentinel, messageBox, scroll } = mountMessageBox({
      scrollTop: 0,
      clientHeight: 300,
      scrollHeight: 700,
    });
    const sentinelRef = { current: sentinel };

    const { result, rerender } = renderHook(
      ({ isActive }) => useIsNearMessageBoxBottom(sentinelRef, 1, isActive),
      { initialProps: { isActive: true } },
    );

    act(() => {
      messageBox.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(false);

    rerender({ isActive: false });
    expect(result.current).toBe(true);

    act(() => {
      scroll.scrollTop = 400;
      messageBox.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(true);

    document.body.removeChild(messageBox);
  });
});

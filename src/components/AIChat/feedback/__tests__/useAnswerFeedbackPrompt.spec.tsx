import * as React from 'react';
import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import { act, renderHook } from '@testing-library/react';
import {
  ANSWER_FEEDBACK_IDLE_MS,
  ANSWER_FEEDBACK_THANKS_MS,
} from '~/components/AIChat/feedback/answer-feedback';
import { FeedbackActivityProvider } from '~/components/AIChat/feedback/feedback-activity';
import { useAnswerFeedbackPrompt } from '~/components/AIChat/feedback/useAnswerFeedbackPrompt';

const setMessageRating = jest.fn();

jest.mock('~/components/AIChat/feedback/useMessageFeedback', () => ({
  useMessageFeedback: () => ({
    ratings: {},
    setMessageRating,
    toggleMessageRating: jest.fn(),
  }),
}));

const botMessage = (id: string): MessageProps => ({
  id,
  role: 'bot',
  name: 'Bot',
  content: 'Completed answer',
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <FeedbackActivityProvider>{children}</FeedbackActivityProvider>
);

describe('useAnswerFeedbackPrompt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens after idle time, records a rating, then clears the thank-you state', () => {
    const { result } = renderHook(() => useAnswerFeedbackPrompt([botMessage('b1')], false), {
      wrapper,
    });

    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS);
    });
    expect(result.current.phase).toBe('form');

    act(() => {
      result.current.submitRating(5);
    });
    expect(setMessageRating).toHaveBeenCalledWith('b1', 5);
    expect(result.current.phase).toBe('complete');

    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_THANKS_MS);
    });
    expect(result.current.phase).toBe('idle');
  });

  it('does not open while scrolled up, then restarts idle after returning to bottom', () => {
    const { result, rerender } = renderHook(
      ({ isNearBottom }) => useAnswerFeedbackPrompt([botMessage('b1')], false, isNearBottom),
      { wrapper, initialProps: { isNearBottom: true } },
    );

    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS / 2);
    });
    rerender({ isNearBottom: false });
    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS);
    });
    expect(result.current.phase).toBe('idle');

    rerender({ isNearBottom: true });
    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS - 1);
    });
    expect(result.current.phase).toBe('idle');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.phase).toBe('form');
  });

  it('hides while the chat is closed and reminds again after reopen idle', () => {
    const { result, rerender } = renderHook(
      ({ isChatVisible }) =>
        useAnswerFeedbackPrompt([botMessage('b1')], false, true, isChatVisible),
      { wrapper, initialProps: { isChatVisible: true } },
    );

    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS);
    });
    expect(result.current.phase).toBe('form');

    rerender({ isChatVisible: false });
    expect(result.current.phase).toBe('idle');

    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS);
    });
    expect(result.current.phase).toBe('idle');

    rerender({ isChatVisible: true });
    act(() => {
      jest.advanceTimersByTime(ANSWER_FEEDBACK_IDLE_MS - 1);
    });
    expect(result.current.phase).toBe('idle');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.phase).toBe('form');
  });
});

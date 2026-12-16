import { act, renderHook } from '@testing-library/react';
import { TrackEvents } from '~/analytics/gen/analytics-types';
import { useMessageFeedback } from '~/components/AIChat/feedback/useMessageFeedback';

const trackEvent = jest.fn();

jest.mock('~/analytics/hooks', () => ({
  useTrackAnalyticsEvent: () => trackEvent,
}));

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useActiveConversation: () => ({ id: 'conv-1' }),
}));

jest.mock('~/shared/providers/Namespace', () => ({
  useNamespace: () => 'ws-a',
}));

describe('useMessageFeedback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stores ratings and tracks set and clear events with context', () => {
    const { result } = renderHook(() => useMessageFeedback('thumbs'));

    act(() => {
      result.current.setMessageRating('msg-1', 5);
    });

    expect(result.current.ratings).toEqual({ 'msg-1': 5 });
    expect(trackEvent).toHaveBeenCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 5,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        conversationId: 'conv-1',
        messageId: 'msg-1',
        workspace: 'ws-a',
        action: 'set',
      }),
    });

    act(() => {
      result.current.toggleMessageRating('msg-1', 5);
    });

    expect(result.current.ratings).toEqual({});
    expect(trackEvent).toHaveBeenLastCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 0,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        conversationId: 'conv-1',
        messageId: 'msg-1',
        workspace: 'ws-a',
        action: 'clear',
      }),
    });
  });

  it('includes a downvote reason in the analytics payload', () => {
    const { result } = renderHook(() => useMessageFeedback('thumbs'));

    act(() => {
      result.current.setMessageRating('msg-1', 1, { reason: 'Too vague' });
    });

    expect(result.current.ratings).toEqual({ 'msg-1': 1 });
    expect(trackEvent).toHaveBeenCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 1,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        conversationId: 'conv-1',
        messageId: 'msg-1',
        workspace: 'ws-a',
        action: 'set',
        reason: 'Too vague',
      }),
    });
  });

  it('does not re-track an unchanged rating', () => {
    const { result } = renderHook(() => useMessageFeedback('thumbs'));

    act(() => {
      result.current.setMessageRating('msg-1', 5);
    });
    act(() => {
      result.current.setMessageRating('msg-1', 5);
    });

    expect(trackEvent).toHaveBeenCalledTimes(1);
  });
});

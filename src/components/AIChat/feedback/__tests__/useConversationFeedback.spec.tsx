import { act, renderHook } from '@testing-library/react';
import { TrackEvents } from '~/analytics/gen/analytics-types';
import { useConversationFeedback } from '~/components/AIChat/feedback/useConversationFeedback';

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

describe('useConversationFeedback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stores a conversation rating and tracks analytics with conversation scope', () => {
    const { result } = renderHook(() => useConversationFeedback('thumbs'));

    act(() => {
      result.current.setConversationRating(5);
    });

    expect(result.current.rating).toBe(5);
    expect(trackEvent).toHaveBeenCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 5,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'conversation',
        conversationId: 'conv-1',
        workspace: 'ws-a',
        action: 'set',
      }),
    });

    act(() => {
      result.current.setConversationRating(null);
    });

    expect(result.current.rating).toBeNull();
    expect(trackEvent).toHaveBeenLastCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 0,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'conversation',
        conversationId: 'conv-1',
        workspace: 'ws-a',
        action: 'clear',
      }),
    });
  });

  it('includes a downvote reason in the analytics payload', () => {
    const { result } = renderHook(() => useConversationFeedback('thumbs'));

    act(() => {
      result.current.setConversationRating(1, { reason: 'Too vague' });
    });

    expect(result.current.rating).toBe(1);
    expect(trackEvent).toHaveBeenCalledWith(TrackEvents.feedback_submitted_event, {
      rating: 1,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'conversation',
        conversationId: 'conv-1',
        workspace: 'ws-a',
        action: 'set',
        reason: 'Too vague',
      }),
    });
  });
});

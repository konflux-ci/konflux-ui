import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import {
  buildMessageFeedbackAnalytics,
  canShowConversationFeedback,
  canShowMessageFeedback,
} from '~/components/AIChat/feedback/message-feedback';

const botMessage = (overrides: Partial<MessageProps> = {}): MessageProps => ({
  role: 'bot',
  content: 'Answer',
  name: 'Bot',
  ...overrides,
});

describe('message-feedback', () => {
  it('shows feedback only for completed assistant answers', () => {
    expect(canShowMessageFeedback(botMessage())).toBe(true);
    expect(canShowMessageFeedback(botMessage({ role: 'user', name: 'You' }))).toBe(false);
    expect(canShowMessageFeedback(botMessage({ isLoading: true, content: '' }))).toBe(false);
    expect(canShowMessageFeedback(botMessage({ content: '   ' }))).toBe(false);
  });

  it('shows conversation feedback when any completed assistant answer exists', () => {
    expect(canShowConversationFeedback([])).toBe(false);
    expect(canShowConversationFeedback([botMessage({ role: 'user', name: 'You' })])).toBe(false);
    expect(canShowConversationFeedback([botMessage()])).toBe(true);
  });

  it('packs non-PII context into the feedback analytics payload', () => {
    expect(
      buildMessageFeedbackAnalytics({
        control: 'thumbs',
        scope: 'message',
        messageId: 'msg-1',
        conversationId: 'conv-1',
        workspace: 'ws-a',
        rating: 5,
      }),
    ).toEqual({
      rating: 5,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'message',
        conversationId: 'conv-1',
        messageId: 'msg-1',
        workspace: 'ws-a',
        action: 'set',
      }),
    });

    expect(
      buildMessageFeedbackAnalytics({
        control: 'thumbs',
        scope: 'conversation',
        conversationId: 'conv-2',
        rating: 1,
        reason: 'Inaccurate answer',
      }),
    ).toEqual({
      rating: 1,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'conversation',
        conversationId: 'conv-2',
        action: 'set',
        reason: 'Inaccurate answer',
      }),
    });

    expect(
      buildMessageFeedbackAnalytics({
        control: 'thumbs',
        scope: 'conversation',
        conversationId: null,
        rating: null,
      }),
    ).toEqual({
      rating: 0,
      feedback: JSON.stringify({
        source: 'ai_chat',
        control: 'thumbs',
        scope: 'conversation',
        conversationId: null,
        action: 'clear',
      }),
    });
  });
});

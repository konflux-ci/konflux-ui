import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import { getLatestFeedbackCandidateId } from '~/components/AIChat/feedback/answer-feedback';

const bot = (id: string, content = 'Answer'): MessageProps => ({
  id,
  role: 'bot',
  name: 'Bot',
  content,
});

describe('answer-feedback', () => {
  it('returns the newest completed assistant message id', () => {
    expect(
      getLatestFeedbackCandidateId([
        { id: 'u1', role: 'user', name: 'You', content: 'Hi' },
        bot('b1'),
        bot('b2', 'Latest'),
      ]),
    ).toBe('b2');
  });

  it('skips loading or empty assistant messages', () => {
    expect(
      getLatestFeedbackCandidateId([
        bot('b1'),
        { id: 'b2', role: 'bot', name: 'Bot', content: '', isLoading: true },
      ]),
    ).toBe('b1');
  });
});

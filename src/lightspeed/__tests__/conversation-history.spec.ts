import { TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';
import { normalizeConversationDetails } from '~/lightspeed/conversation-history';

describe('conversation-history', () => {
  it('normalizes list entries and skips unusable or temporary ids', () => {
    expect(
      normalizeConversationDetails([
        wireConversationDetails({
          id: 'keep',
          createdAt: null,
          lastMessageAt: '2026-01-02T00:00:00Z',
          topicSummary: '  Pipeline failure  ',
        }),
        wireConversationDetails({
          id: '',
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: '2026-01-01T00:00:00Z',
        }),
        wireConversationDetails({
          id: 'missing-last',
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: null,
        }),
        wireConversationDetails({
          id: TEMP_CONVERSATION_ID,
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: '2026-01-01T00:00:00Z',
        }),
      ]),
    ).toEqual([
      {
        id: 'keep',
        createdAt: '2026-01-02T00:00:00Z',
        lastMessageAt: '2026-01-02T00:00:00Z',
        topicSummary: 'Pipeline failure',
      },
    ]);
  });
});

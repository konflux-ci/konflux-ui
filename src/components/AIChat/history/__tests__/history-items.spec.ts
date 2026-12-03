import {
  filterHistoryConversationItems,
  toHistoryConversationItems,
  toHistoryConversationLabel,
} from '~/components/AIChat/history/history-items';
import { utcDateTimeFormatter } from '~/shared/components/timestamp/datetime';

describe('history-items', () => {
  it('formats topic summaries and untitled UTC labels', () => {
    expect(
      toHistoryConversationLabel({
        id: '1',
        createdAt: '2026-03-01T12:00:00Z',
        lastMessageAt: '2026-03-01T12:00:00Z',
        topicSummary: '  Build failed  ',
      }),
    ).toBe('Build failed');

    const createdAt = '2026-03-01T12:00:00Z';
    expect(
      toHistoryConversationLabel({
        id: '2',
        createdAt,
        lastMessageAt: createdAt,
      }),
    ).toBe(`Untitled conversation, ${utcDateTimeFormatter.format(new Date(createdAt))}`);
  });

  it('sorts newest first and filters by displayed label', () => {
    const items = toHistoryConversationItems([
      {
        id: 'older',
        createdAt: '2026-01-01T00:00:00Z',
        lastMessageAt: '2026-01-01T00:00:00Z',
        topicSummary: 'Older thread',
      },
      {
        id: 'newer',
        createdAt: '2026-02-01T00:00:00Z',
        lastMessageAt: '2026-02-01T00:00:00Z',
        topicSummary: 'Pipeline failure',
      },
    ]);

    expect(items.map((item) => item.id)).toEqual(['newer', 'older']);
    expect(filterHistoryConversationItems(items, 'pipe').map((item) => item.id)).toEqual([
      'newer',
    ]);
  });
});

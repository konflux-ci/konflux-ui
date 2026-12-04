import type { Conversation } from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { orderBy } from 'lodash-es';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { utcDateTimeFormatter } from '~/shared/components/timestamp/datetime';
import { filterByText } from '~/utils/text-filter-utils';

const UNTITLED_CONVERSATION = 'Untitled conversation';

const formatUntitledLabel = (createdAt: string): string => {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) {
    return UNTITLED_CONVERSATION;
  }

  return `${UNTITLED_CONVERSATION}, ${utcDateTimeFormatter.format(created)}`;
};

export const toHistoryConversationLabel = (record: ConversationRecord): string =>
  record.topicSummary?.trim() || formatUntitledLabel(record.createdAt);

/** Sort newest-first and map records to PatternFly history rows. */
export const toHistoryConversationItems = (records: ConversationRecord[]): Conversation[] =>
  orderBy(records, [(record) => Date.parse(record.lastMessageAt)], ['desc']).map((record) => ({
    id: record.id,
    text: toHistoryConversationLabel(record),
  }));

export const filterHistoryConversationItems = (
  items: Conversation[],
  searchValue: string,
): Conversation[] => filterByText(items, searchValue, (item) => item.text);

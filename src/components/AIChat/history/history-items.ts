import type { Conversation } from '@patternfly/chatbot/dist/dynamic/ChatbotConversationHistoryNav';
import { orderBy } from 'lodash-es';
import {
  KONFLUX_AI_HISTORY_EMPTY_TITLE,
  KONFLUX_AI_HISTORY_EMPTY_BODY,
  KONFLUX_AI_HISTORY_NO_RESULTS_TITLE,
  KONFLUX_AI_HISTORY_NO_RESULTS_BODY,
} from '~/components/AIChat/const';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { utcDateTimeFormatter } from '~/shared/components/timestamp/datetime';
import { textMatch } from '~/utils/text-filter-utils';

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
): Conversation[] => {
  const term = searchValue.trim();
  if (!term) return items;
  return items.filter((item) => textMatch(item.text, term));
};

export const getHistoryEmptyState = (search: string, matches: number, hasFeedback: boolean) => {
  if (matches || hasFeedback) return undefined;
  return search.trim()
    ? {
        titleText: KONFLUX_AI_HISTORY_NO_RESULTS_TITLE,
        bodyText: KONFLUX_AI_HISTORY_NO_RESULTS_BODY,
      }
    : { titleText: KONFLUX_AI_HISTORY_EMPTY_TITLE, bodyText: KONFLUX_AI_HISTORY_EMPTY_BODY };
};

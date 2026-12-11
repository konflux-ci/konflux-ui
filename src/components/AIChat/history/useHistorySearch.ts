import * as React from 'react';
import type { ConversationRecord } from '~/lightspeed/conversation-history';
import { filterHistoryConversationItems, toHistoryConversationItems } from './history-items';

export const useHistorySearch = (records: ConversationRecord[]) => {
  const [value, setValue] = React.useState('');
  const items = React.useMemo(() => toHistoryConversationItems(records), [records]);
  const matches = React.useMemo(() => filterHistoryConversationItems(items, value), [items, value]);
  return { value, setValue, matches };
};

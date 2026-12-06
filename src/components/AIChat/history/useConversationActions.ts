import { useMutation } from '@tanstack/react-query';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';

export const getConversationActionError = (error: unknown): string =>
  error instanceof Error && error.message === KONFLUX_AI_HISTORY_BUSY
    ? KONFLUX_AI_HISTORY_BUSY
    : getChatErrorMessage(error);

export const useDeleteConversationMutation = (deleteConversation: (id: string) => Promise<void>) =>
  useMutation({
    mutationFn: (id: string) => deleteConversation(id),
    retry: false,
    networkMode: 'always',
  });

export const useRenameConversation = () =>
  useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      getLightspeedClient().renameConversation(id, title),
    retry: false,
    networkMode: 'always',
  });

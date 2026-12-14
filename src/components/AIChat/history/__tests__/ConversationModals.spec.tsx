import * as React from 'react';
import { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KONFLUX_AI_ERROR_PERMISSION } from '~/components/AIChat/chat-errors';
import { KONFLUX_AI_HISTORY_BUSY } from '~/components/AIChat/const';
import { AIChatHistoryDrawer } from '~/components/AIChat/history/AIChatHistoryDrawer';
import { useConversationList } from '~/components/AIChat/history/useConversationList';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';
import { useHistoryDrawer } from '~/components/AIChat/history/useHistoryDrawer';
import { ModalProvider } from '~/components/modal/ModalProvider';
import { renderWithQueryClient } from '~/unit-test-utils';

const deleteConversation = jest.fn();

jest.mock('~/components/AIChat/history/useDeleteConversation', () => ({
  useDeleteConversation: () => deleteConversation,
}));

beforeEach(() => {
  jest.clearAllMocks();
  deleteConversation.mockResolvedValue(undefined);
});

jest.mock('~/components/AIChat/history/useConversationList');
jest.mock('~/components/AIChat/history/useConversationNavigation');

const HistoryDrawerHarness: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isDrawerOpen, setIsDrawerOpen, toggleRef, closeOnSuccess } = useHistoryDrawer(true);

  return (
    <AIChatHistoryDrawer
      isHistoryEnabled
      isDrawerOpen={isDrawerOpen}
      setIsDrawerOpen={setIsDrawerOpen}
      historyToggleRef={toggleRef}
      closeOnSuccess={closeOnSuccess}
      displayMode={ChatbotDisplayMode.default}
      onToggleDisplayMode={jest.fn()}
      onCloseChat={jest.fn()}
    >
      {children}
    </AIChatHistoryDrawer>
  );
};

const openRowMenu = async () => {
  const user = userEvent.setup();
  const selectConversation = jest.fn();
  jest.mocked(useConversationNavigation).mockReturnValue({
    activeConversationId: 'other',
    clearCommandError: jest.fn(),
    selectConversation,
    startNewChat: jest.fn(),
    isCommandDisabled: false,
  });
  const refresh = jest.fn();
  jest.mocked(useConversationList).mockReturnValue({
    records: [
      {
        id: 'chat',
        topicSummary: 'Build logs',
        createdAt: '2026-01-01',
        lastMessageAt: '2026-01-01',
      },
    ],
    isLoading: false,
    refresh,
  });
  renderWithQueryClient(
    <ModalProvider>
      <HistoryDrawerHarness>Transcript</HistoryDrawerHarness>
    </ModalProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'Chat history drawer' }));
  const search = screen.getByRole('textbox', { name: 'Search conversations' });
  await user.type(search, 'Build');
  await user.click(screen.getByRole('menuitem', { name: 'Build logs options' }));
  refresh.mockClear();
  return { user, selectConversation, search, refresh };
};

afterEach(() => jest.restoreAllMocks());

it('validates the name, keeps a failed rename open, and refreshes once on success', async () => {
  const put = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  const { user, refresh } = await openRowMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();
  await waitFor(() =>
    expect(screen.queryByRole('menuitem', { name: 'Rename' })).not.toBeInTheDocument(),
  );
  const confirm = screen.getByRole('button', { name: 'Rename' });
  expect(confirm).toBeDisabled();
  const input = screen.getByRole('textbox', { name: /name/i });
  await user.clear(input);
  await user.type(input, ' ');
  expect(confirm).toBeDisabled();
  await user.type(input, 'Pipeline logs ');
  await user.click(confirm);
  expect(await screen.findByText(KONFLUX_AI_ERROR_PERMISSION)).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();
  await user.click(confirm);
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Rename conversation' })).not.toBeInTheDocument(),
  );
  expect(put).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenLastCalledWith(
    '/api/plugins/lightspeed/v1/conversations/chat',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ ['topic_summary']: 'Pipeline logs' }),
    }),
  );
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('keeps a pending rename open by disabling Cancel until the request settles', async () => {
  let resolveRename!: (response: Response) => void;
  jest.spyOn(global, 'fetch').mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRename = resolve;
      }),
  );
  const { user, refresh } = await openRowMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
  const input = screen.getByRole('textbox', { name: /name/i });
  await user.clear(input);
  await user.type(input, 'Pipeline logs');
  await user.click(screen.getByRole('button', { name: 'Rename' }));
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  await waitFor(() => expect(cancel).toBeDisabled());
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();
  const closeButtons = screen.getAllByRole('button', { name: 'Close' });
  await user.click(closeButtons[closeButtons.length - 1]);
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();

  act(() => {
    resolveRename(new Response(null, { status: 200 }));
  });
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Rename conversation' })).not.toBeInTheDocument(),
  );
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('requires confirmation and keeps a busy delete available for retry', async () => {
  deleteConversation.mockRejectedValueOnce(new Error(KONFLUX_AI_HISTORY_BUSY));
  const { user, refresh } = await openRowMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
  expect(document.querySelectorAll('#hacDev-modal-container')).toHaveLength(1);
  expect(deleteConversation).not.toHaveBeenCalled();
  const confirm = screen.getByRole('button', { name: 'Delete' });
  await user.click(confirm);
  expect(await screen.findByText(KONFLUX_AI_HISTORY_BUSY)).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
  await user.click(confirm);
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Delete conversation' })).not.toBeInTheDocument(),
  );
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(deleteConversation).toHaveBeenCalledTimes(2);
  expect(deleteConversation).toHaveBeenCalledWith('chat');
});

it('opens a row action without selecting that conversation and preserves search on Escape', async () => {
  const { user, selectConversation } = await openRowMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
  expect(screen.getByRole('dialog', { name: 'Rename conversation' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: /name/i })).toHaveValue('Build logs');
  await user.click(screen.getByRole('textbox', { name: /name/i }));
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Rename conversation' })).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Search conversations' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'Search conversations' })).toHaveValue('Build');
  expect(selectConversation).not.toHaveBeenCalled();
});

it('returns focus to search after a successful delete', async () => {
  const { user, search } = await openRowMenu();
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(search).toHaveFocus());
});

import * as React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConversationMutations } from '~/components/AIChat/history/useConversationMutations';
import { updateListedConversationTopicSummary } from '~/lightspeed/lightspeedClient';

const mockUseClient = jest.fn();
const mockShowModal = jest.fn();

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useClient: () => mockUseClient(),
}));

jest.mock('~/components/modal/ModalProvider', () => ({
  useModalLauncher: () => mockShowModal,
}));

jest.mock('~/lightspeed/lightspeedClient', () => ({
  updateListedConversationTopicSummary: jest.fn(),
}));

jest.mock('~/components/AIChat/components/AIChatDeleteConversationModal', () => ({
  createAIChatDeleteConversationModal: (props: unknown) => {
    const launcher = Object.assign(() => null, { props });
    return launcher;
  },
}));

jest.mock('~/components/AIChat/components/AIChatRenameConversationModal', () => ({
  createAIChatRenameConversationModal: (props: unknown) => {
    const launcher = Object.assign(() => null, { props });
    return launcher;
  },
}));

const mockUpdateListedConversationTopicSummary =
  updateListedConversationTopicSummary as jest.MockedFunction<
    typeof updateListedConversationTopicSummary
  >;

describe('useConversationMutations', () => {
  const refreshConversations = jest.fn();
  const startNewChat = jest.fn();
  const updateConversation = jest.fn();
  const deleteConversation = jest.fn();

  const renderMenu = () => {
    const { result } = renderHook(() =>
      useConversationMutations({
        activeConversationId: 'older',
        refreshConversations,
        startNewChat,
      }),
    );
    const conversations = result.current.attachMenuActions([
      { id: 'older', text: 'Pipeline failure' },
    ]);
    const menuItems = conversations[0]?.menuItems;
    if (!React.isValidElement(menuItems)) {
      throw new Error('Expected conversation menu items');
    }
    render(menuItems);
    return result;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    refreshConversations.mockResolvedValue(undefined);
    startNewChat.mockResolvedValue({ ok: true });
    updateConversation.mockResolvedValue(undefined);
    deleteConversation.mockResolvedValue(undefined);
    mockUpdateListedConversationTopicSummary.mockResolvedValue(undefined);
    mockUseClient.mockReturnValue({ updateConversation, deleteConversation });
  });

  it('attaches rename and delete menu actions', () => {
    const { result } = renderHook(() =>
      useConversationMutations({
        activeConversationId: 'older',
        refreshConversations,
        startNewChat,
      }),
    );

    const [conversation] = result.current.attachMenuActions([
      { id: 'older', text: 'Pipeline failure' },
    ]);

    expect(conversation.label).toBe('Pipeline failure options');
    expect(conversation.menuItems).toBeDefined();
  });

  it('opens rename and delete modal launchers from menu actions', async () => {
    const user = userEvent.setup();
    renderMenu();

    expect(screen.getByRole('menuitem', { name: 'Delete' }).closest('li')).toHaveClass(
      'pf-m-danger',
    );

    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
    expect(mockShowModal).toHaveBeenCalledTimes(1);
    expect(mockShowModal.mock.calls[0][0].props).toEqual(
      expect.objectContaining({
        conversationId: 'older',
        currentName: 'Pipeline failure',
        onRename: expect.any(Function),
      }),
    );

    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(mockShowModal).toHaveBeenCalledTimes(2);
    expect(mockShowModal.mock.calls[1][0].props).toEqual(
      expect.objectContaining({
        conversationId: 'older',
        currentName: 'Pipeline failure',
        onDelete: expect.any(Function),
      }),
    );
  });

  it('renames through the Lightspeed v1 list write then v2 cache update', async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));

    await act(async () => {
      await mockShowModal.mock.calls[0][0].props.onRename('Renamed chat');
    });

    expect(mockUpdateListedConversationTopicSummary).toHaveBeenCalledWith('older', 'Renamed chat');
    expect(updateConversation).toHaveBeenCalledWith('older', 'Renamed chat');
    expect(mockUpdateListedConversationTopicSummary.mock.invocationCallOrder[0]).toBeLessThan(
      updateConversation.mock.invocationCallOrder[0],
    );
    expect(refreshConversations).toHaveBeenCalledTimes(1);
  });

  it('deletes and starts a new chat when the active conversation is removed', async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

    await act(async () => {
      await mockShowModal.mock.calls[0][0].props.onDelete();
    });

    expect(deleteConversation).toHaveBeenCalledWith('older');
    expect(startNewChat).toHaveBeenCalledTimes(1);
    expect(refreshConversations).toHaveBeenCalledTimes(1);
  });
});

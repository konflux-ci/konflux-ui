import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LightspeedClientError } from '@redhat-cloud-services/lightspeed-client';
import {
  KONFLUX_AI_ERROR_NOT_FOUND,
  KONFLUX_AI_ERROR_UNAVAILABLE,
} from '~/components/AIChat/chat-errors';
import {
  AIChatRenameConversationModal,
  createAIChatRenameConversationModal,
} from '~/components/AIChat/components/AIChatRenameConversationModal';

const mockLoggerError = jest.fn();

jest.mock('~/monitoring/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
  },
}));

describe('AIChatRenameConversationModal', () => {
  const onClose = jest.fn();
  const onRename = jest.fn();

  const renderRenameModal = () =>
    render(
      <AIChatRenameConversationModal
        conversationId="conv-1"
        currentName="Pipeline failure"
        onRename={onRename}
        onClose={onClose}
        modalProps={{
          isOpen: true,
          appendTo: () => document.body,
        }}
      />,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    onRename.mockResolvedValue(undefined);
  });

  it('renames with the trimmed name', async () => {
    const user = userEvent.setup();
    renderRenameModal();

    const nameInput = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(nameInput);
    await user.type(nameInput, '  Renamed chat  ');
    await user.click(screen.getByRole('button', { name: 'Rename' }));

    await waitFor(() => {
      expect(onRename).toHaveBeenCalledWith('Renamed chat');
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open when rename fails', async () => {
    onRename.mockRejectedValue(new LightspeedClientError(404, 'Not Found', 'missing'));
    const user = userEvent.setup();
    renderRenameModal();

    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByText(KONFLUX_AI_ERROR_NOT_FOUND)).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_ERROR_NOT_FOUND)).not.toHaveTextContent('missing');
    expect(onClose).not.toHaveBeenCalled();
    expect(mockLoggerError).toHaveBeenCalledWith(
      'Failed to rename Lightspeed conversation',
      expect.any(Error),
      expect.objectContaining({ conversationId: 'conv-1' }),
    );
  });

  it('hides raw rename failures behind the unavailable message', async () => {
    onRename.mockRejectedValue(new Error('https://internal.example/secret'));
    const user = userEvent.setup();
    renderRenameModal();

    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByText(KONFLUX_AI_ERROR_UNAVAILABLE)).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_ERROR_UNAVAILABLE)).not.toHaveTextContent(
      'internal.example',
    );
  });

  it('creates a launcher that appends into the AI chat portal', () => {
    const portal = document.createElement('aside');
    portal.id = 'konflux-ai-chat';
    document.body.appendChild(portal);

    const element = createAIChatRenameConversationModal({
      conversationId: 'conv-1',
      currentName: 'Pipeline failure',
      onRename,
    })(jest.fn());

    expect(element.props.modalProps.appendTo()).toBe(portal);
    expect(element.props.modalProps['data-test']).toBe('ai-chat-rename-conversation-modal');

    portal.remove();
  });
});

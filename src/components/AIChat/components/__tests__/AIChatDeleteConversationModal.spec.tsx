import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIClientError } from '@redhat-cloud-services/ai-client-common';
import { KONFLUX_AI_ERROR_PERMISSION } from '~/components/AIChat/chat-errors';
import {
  AIChatDeleteConversationModal,
  createAIChatDeleteConversationModal,
} from '~/components/AIChat/components/AIChatDeleteConversationModal';

const mockLoggerError = jest.fn();

jest.mock('~/monitoring/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
  },
}));

describe('AIChatDeleteConversationModal', () => {
  const onClose = jest.fn();
  const onDelete = jest.fn();

  const renderDeleteModal = () =>
    render(
      <AIChatDeleteConversationModal
        conversationId="conv-1"
        currentName="Pipeline failure"
        onDelete={onDelete}
        onClose={onClose}
        modalProps={{
          isOpen: true,
          appendTo: () => document.body,
        }}
      />,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    onDelete.mockResolvedValue(undefined);
  });

  it('deletes only after confirmation', async () => {
    const user = userEvent.setup();
    renderDeleteModal();

    expect(screen.getByText('Pipeline failure')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledTimes(1);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels without deleting', async () => {
    const user = userEvent.setup();
    renderDeleteModal();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and shows a mapped failure', async () => {
    onDelete.mockRejectedValue(new AIClientError(403, 'Forbidden', 'denied'));
    const user = userEvent.setup();
    renderDeleteModal();

    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText(KONFLUX_AI_ERROR_PERMISSION)).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_ERROR_PERMISSION)).not.toHaveTextContent('denied');
    expect(onClose).not.toHaveBeenCalled();
    expect(mockLoggerError).toHaveBeenCalledWith(
      'Failed to delete Lightspeed conversation',
      expect.any(Error),
      expect.objectContaining({ conversationId: 'conv-1' }),
    );
  });

  it('creates a launcher that appends into the AI chat portal', () => {
    const portal = document.createElement('aside');
    portal.id = 'konflux-ai-chat';
    document.body.appendChild(portal);

    const element = createAIChatDeleteConversationModal({
      conversationId: 'conv-1',
      currentName: 'Pipeline failure',
      onDelete,
    })(jest.fn());

    expect(element.props.modalProps.appendTo()).toBe(portal);
    expect(element.props.modalProps['data-test']).toBe('ai-chat-delete-conversation-modal');

    portal.remove();
  });
});

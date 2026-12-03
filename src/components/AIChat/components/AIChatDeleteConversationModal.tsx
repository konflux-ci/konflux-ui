import * as React from 'react';
import {
  Alert,
  AlertVariant,
  Button,
  ButtonVariant,
  Content,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalVariant,
} from '@patternfly/react-core';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import { getAIChatPortalContainer } from '~/components/AIChat/const';
import {
  createRawModalLauncher,
  type RawComponentProps,
} from '~/components/modal/createModalLauncher';
import { logger } from '~/monitoring/logger';

type AIChatDeleteConversationModalProps = RawComponentProps & {
  conversationId: string;
  currentName: string;
  onDelete: () => Promise<void>;
};

export const AIChatDeleteConversationModal: React.FC<AIChatDeleteConversationModalProps> = ({
  conversationId,
  currentName,
  onDelete,
  onClose,
  modalProps,
}) => {
  const [errorMessage, setErrorMessage] = React.useState<string>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { isOpen, title, variant, ...rest } = modalProps || {};

  const handleDelete = async () => {
    setIsSubmitting(true);
    setErrorMessage(undefined);

    try {
      await onDelete();
      onClose?.();
    } catch (error) {
      logger.error(
        'Failed to delete Lightspeed conversation',
        error instanceof Error ? error : new Error(String(error)),
        { conversationId },
      );
      setErrorMessage(getChatErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal {...rest} isOpen={isOpen} onClose={onClose} variant={variant}>
      <ModalHeader title={title} />
      <ModalBody>
        {errorMessage ? (
          <Alert
            className="pf-v6-u-mb-md"
            isInline
            title={errorMessage}
            variant={AlertVariant.danger}
          />
        ) : null}
        <Content>
          Are you sure you want to delete <strong>{currentName}</strong>? This action cannot be
          undone.
        </Content>
      </ModalBody>
      <ModalFooter>
        <Button
          data-test="ai-chat-delete-conversation-confirm"
          isDisabled={isSubmitting}
          isLoading={isSubmitting}
          onClick={() => {
            void handleDelete();
          }}
          variant={ButtonVariant.danger}
        >
          Delete
        </Button>
        <Button variant={ButtonVariant.link} onClick={() => onClose?.()}>
          Cancel
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export const createAIChatDeleteConversationModal = (
  props: Omit<AIChatDeleteConversationModalProps, 'onClose' | 'modalProps'>,
) =>
  createRawModalLauncher(AIChatDeleteConversationModal, {
    'data-test': 'ai-chat-delete-conversation-modal',
    appendTo: getAIChatPortalContainer,
    title: 'Delete conversation',
    variant: ModalVariant.small,
  })(props);

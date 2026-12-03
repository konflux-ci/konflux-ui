import * as React from 'react';
import {
  Alert,
  AlertVariant,
  Button,
  ButtonType,
  ButtonVariant,
  Form,
  FormGroup,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalVariant,
  TextInput,
} from '@patternfly/react-core';
import { getChatErrorMessage } from '~/components/AIChat/chat-errors';
import {
  getAIChatPortalContainer,
  KONFLUX_AI_MAX_TOPIC_SUMMARY_LENGTH,
} from '~/components/AIChat/const';
import {
  createRawModalLauncher,
  type RawComponentProps,
} from '~/components/modal/createModalLauncher';
import { logger } from '~/monitoring/logger';

type AIChatRenameConversationModalProps = RawComponentProps & {
  conversationId: string;
  currentName: string;
  onRename: (newName: string) => Promise<void>;
};

export const AIChatRenameConversationModal: React.FC<AIChatRenameConversationModalProps> = ({
  conversationId,
  currentName,
  onRename,
  onClose,
  modalProps,
}) => {
  const [name, setName] = React.useState(currentName);
  const [errorMessage, setErrorMessage] = React.useState<string>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { isOpen, title, variant, ...rest } = modalProps || {};

  const handleRename = async () => {
    const trimmedName = name.trim();
    if (isSubmitting || !trimmedName) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(undefined);

    try {
      await onRename(trimmedName);
      onClose?.();
    } catch (error) {
      logger.error(
        'Failed to rename Lightspeed conversation',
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
      <Form
        onSubmit={(event) => {
          event.preventDefault();
          void handleRename();
        }}
      >
        <ModalBody>
          {errorMessage ? (
            <Alert
              className="pf-v6-u-mb-md"
              isInline
              title={errorMessage}
              variant={AlertVariant.danger}
            />
          ) : null}
          <FormGroup fieldId="ai-chat-conversation-name" isRequired label="Name">
            <TextInput
              autoFocus
              id="ai-chat-conversation-name"
              data-test="ai-chat-conversation-name-input"
              isRequired
              maxLength={KONFLUX_AI_MAX_TOPIC_SUMMARY_LENGTH}
              name="ai-chat-conversation-name"
              onChange={(_event, value) => setName(value)}
              value={name}
            />
          </FormGroup>
        </ModalBody>
        <ModalFooter>
          <Button
            data-test="ai-chat-rename-conversation-confirm"
            isDisabled={!name.trim() || isSubmitting}
            isLoading={isSubmitting}
            type={ButtonType.submit}
            variant={ButtonVariant.primary}
          >
            Rename
          </Button>
          <Button variant={ButtonVariant.link} onClick={() => onClose?.()}>
            Cancel
          </Button>
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export const createAIChatRenameConversationModal = (
  props: Omit<AIChatRenameConversationModalProps, 'onClose' | 'modalProps'>,
) =>
  createRawModalLauncher(AIChatRenameConversationModal, {
    'data-test': 'ai-chat-rename-conversation-modal',
    appendTo: getAIChatPortalContainer,
    title: 'Rename conversation',
    variant: ModalVariant.small,
  })(props);

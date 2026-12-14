import * as React from 'react';
import {
  Alert,
  AlertVariant,
  Button,
  ButtonVariant,
  Flex,
  Form,
  FormGroup,
  Modal,
  ModalBody,
  ModalVariant,
  TextInput,
} from '@patternfly/react-core';
import {
  createRawModalLauncher,
  type RawComponentProps,
} from '~/components/modal/createModalLauncher';
import { getConversationActionError, useRenameConversation } from './useConversationActions';

const MAX_TITLE_LENGTH = 1000;
const title = 'Rename conversation';

type RenameConversationModalResult = { saved?: boolean };

type RenameConversationModalProps = RawComponentProps<RenameConversationModalResult> & {
  id: string;
  text: string;
};

const RenameConversation = ({ id, text, onClose, modalProps }: RenameConversationModalProps) => {
  const [name, setName] = React.useState(text);
  const rename = useRenameConversation();
  const trimmed = name.trim();
  const { isOpen, title: modalTitle, variant, ...modalRest } = modalProps || {};
  const close = (event?: KeyboardEvent | React.MouseEvent) => {
    if (!rename.isPending) {
      onClose?.(event);
    }
  };

  return (
    <Modal {...modalRest} title={modalTitle} variant={variant} isOpen={isOpen} onClose={close}>
      <ModalBody>
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            if (!rename.isPending && trimmed && trimmed !== text) {
              rename.mutate(
                { id, title: trimmed },
                {
                  onSuccess: () => onClose?.(undefined, { saved: true }),
                },
              );
            }
          }}
        >
          {rename.error ? (
            <Alert
              isInline
              title={getConversationActionError(rename.error)}
              variant={AlertVariant.danger}
            />
          ) : null}
          <FormGroup fieldId="conversation-name" isRequired label="Name">
            <TextInput
              id="conversation-name"
              isRequired
              autoFocus
              maxLength={MAX_TITLE_LENGTH}
              value={name}
              isDisabled={rename.isPending}
              onChange={(_event, value) => setName(value)}
            />
          </FormGroup>
          <Flex>
            <Button
              type="submit"
              variant={ButtonVariant.primary}
              isLoading={rename.isPending}
              isDisabled={rename.isPending || !trimmed || trimmed === text}
            >
              Rename
            </Button>
            <Button variant={ButtonVariant.link} isDisabled={rename.isPending} onClick={close}>
              Cancel
            </Button>
          </Flex>
        </Form>
      </ModalBody>
    </Modal>
  );
};

export const renameConversationModal = createRawModalLauncher<
  RenameConversationModalResult,
  RenameConversationModalProps
>(RenameConversation, {
  'data-test': 'rename-conversation-modal',
  'aria-label': title,
  title,
  variant: ModalVariant.small,
});

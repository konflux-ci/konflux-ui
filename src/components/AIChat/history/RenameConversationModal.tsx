import * as React from 'react';
import {
  Alert,
  AlertVariant,
  Button,
  ButtonVariant,
  Flex,
  Form,
  FormGroup,
  ModalVariant,
  TextInput,
} from '@patternfly/react-core';
import { createModalLauncher, type ComponentProps } from '~/components/modal/createModalLauncher';
import { getConversationActionError, useRenameConversation } from './useConversationActions';

const MAX_TITLE_LENGTH = 1000;
const title = 'Rename conversation';

type RenameConversationModalProps = ComponentProps & {
  id: string;
  text: string;
};

const RenameConversation = ({ id, text, onClose }: RenameConversationModalProps) => {
  const [name, setName] = React.useState(text);
  const rename = useRenameConversation();
  const trimmed = name.trim();

  return (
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
        <Button variant={ButtonVariant.link} isDisabled={rename.isPending} onClick={onClose}>
          Cancel
        </Button>
      </Flex>
    </Form>
  );
};

export const renameConversationModal = createModalLauncher(RenameConversation, {
  'data-test': 'rename-conversation-modal',
  'aria-label': title,
  title,
  variant: ModalVariant.small,
});

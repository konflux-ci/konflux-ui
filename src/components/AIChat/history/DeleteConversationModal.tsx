import {
  Alert,
  AlertVariant,
  Button,
  ButtonVariant,
  Content,
  Flex,
  ModalVariant,
} from '@patternfly/react-core';
import { createModalLauncher, type ComponentProps } from '~/components/modal/createModalLauncher';
import {
  getConversationActionError,
  useDeleteConversationMutation,
} from './useConversationActions';

const title = 'Delete conversation';

type DeleteConversationModalProps = ComponentProps & {
  id: string;
  text: string;
  onDelete: (id: string) => Promise<void>;
};

const DeleteConversation = ({ id, text, onDelete, onClose }: DeleteConversationModalProps) => {
  const remove = useDeleteConversationMutation(onDelete);

  return (
    <>
      <Content>Delete “{text}”? This action cannot be undone.</Content>
      {remove.error ? (
        <Alert
          isInline
          title={getConversationActionError(remove.error)}
          variant={AlertVariant.danger}
        />
      ) : null}
      <Flex>
        <Button
          variant={ButtonVariant.danger}
          isLoading={remove.isPending}
          isDisabled={remove.isPending}
          onClick={() =>
            remove.mutate(id, {
              onSuccess: () => onClose?.(undefined, { saved: true }),
            })
          }
        >
          Delete
        </Button>
        <Button variant={ButtonVariant.link} onClick={onClose}>
          Cancel
        </Button>
      </Flex>
    </>
  );
};

export const deleteConversationModal = createModalLauncher(DeleteConversation, {
  'data-test': 'delete-conversation-modal',
  'aria-label': title,
  title,
  variant: ModalVariant.small,
});

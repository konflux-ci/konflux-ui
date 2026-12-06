import { DropdownItem, DropdownList } from '@patternfly/react-core';
import { useAIChatRuntime } from '~/components/AIChat/AIChatRuntimeContext';
import { useModalLauncher } from '~/components/modal/ModalProvider';
import { deleteConversationModal } from './DeleteConversationModal';
import { renameConversationModal } from './RenameConversationModal';

type ConversationMenuProps = {
  id: string;
  text: string;
  onSaved: () => void;
};

export const ConversationMenu = ({ id, text, onSaved }: ConversationMenuProps) => {
  const showModal = useModalLauncher();
  const { deleteConversation } = useAIChatRuntime();

  return (
    <DropdownList>
      <DropdownItem
        value="rename"
        onClick={() =>
          showModal(
            renameConversationModal({
              id,
              text,
            }),
          )?.closed?.then((result) => {
            if (result?.saved) onSaved();
          })
        }
      >
        Rename
      </DropdownItem>
      <DropdownItem
        value="delete"
        isDanger
        onClick={() =>
          showModal(
            deleteConversationModal({
              id,
              text,
              onDelete: deleteConversation,
            }),
          )?.closed?.then((result) => {
            if (result?.saved) onSaved();
          })
        }
      >
        Delete
      </DropdownItem>
    </DropdownList>
  );
};

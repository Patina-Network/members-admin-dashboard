import { Alert, Button, Group, Modal, Stack } from "@mantine/core";

import type { AddMembersModalProps } from "@/app/database/_components/shared/types";
import type { AddMemberModal } from "@/app/database/_hooks/useAddMemberModal";

import { MemberFields } from "@/app/database/_components/forms/MemberFields";
import { BulkMembers } from "@/app/database/_components/import/BulkMembers";
import { useAddMemberModal } from "@/app/database/_hooks/useAddMemberModal";

function SingleMemberForm({ modal }: { modal: AddMemberModal }) {
  const { addMember } = modal;

  return (
    <>
      <Button
        variant="light"
        mb="md"
        onClick={modal.showBulk}
        disabled={addMember.isPending}
      >
        Upload Bulk Member(s)
      </Button>
      <form noValidate onSubmit={modal.handleSubmit}>
        <Stack>
          {addMember.error !== null && (
            <Alert color="red" role="alert">
              {addMember.error.message}
            </Alert>
          )}
          <MemberFields
            form={modal.form}
            pending={addMember.isPending}
            details={modal.details}
            setDetails={modal.setDetails}
          />
          <Group justify="flex-end">
            <Button
              variant="default"
              disabled={addMember.isPending}
              onClick={modal.close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={addMember.isPending}
              disabled={addMember.isPending}
            >
              Add
            </Button>
          </Group>
        </Stack>
      </form>
    </>
  );
}

export function AddMembersModal({
  opened,
  onCreated,
  onClose,
}: AddMembersModalProps) {
  const modal = useAddMemberModal(onCreated, onClose);

  return (
    <Modal
      opened={opened}
      onClose={modal.close}
      title={modal.bulk ? "Import members from CSV" : "Add member"}
      size="lg"
      centered
      closeOnClickOutside={!modal.busy}
      closeOnEscape={!modal.busy}
      withCloseButton={!modal.busy}
    >
      {modal.bulk ?
        <BulkMembers
          onBack={modal.showSingle}
          onPending={modal.setBulkPending}
        />
      : <SingleMemberForm modal={modal} />}
    </Modal>
  );
}

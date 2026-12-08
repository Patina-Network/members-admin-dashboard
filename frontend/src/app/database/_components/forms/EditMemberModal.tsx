import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";

import type {
  EditMemberFormProps,
  EditMemberModalProps,
} from "@/app/database/_components/shared/types";

import { MemberFields } from "@/app/database/_components/forms/MemberFields";
import { useEditMemberModal } from "@/app/database/_hooks/useEditMemberModal";
import { useMemberDetailsQuery } from "@/lib/api/queries/members";

export function EditMemberModal({ member, onClose }: EditMemberModalProps) {
  const query = useMemberDetailsQuery(member.member_id);

  return query.isSuccess ?
      <EditMemberForm member={query.data} onClose={onClose} />
    : <Modal opened onClose={onClose} title="Edit member" size="lg" centered>
        {query.isError ?
          <Alert color="red" role="alert">
            {query.error.message}
            <Button onClick={() => void query.refetch()}>Retry</Button>
          </Alert>
        : <Text>Loading member details…</Text>}
      </Modal>;
}

function EditMemberForm({ member, onClose }: EditMemberFormProps) {
  const modal = useEditMemberModal(member, onClose);
  const { update } = modal;

  return (
    <Modal
      opened
      onClose={modal.close}
      title="Edit member"
      size="lg"
      centered
      closeOnClickOutside={!update.isPending}
      closeOnEscape={!update.isPending}
      withCloseButton={!update.isPending}
    >
      <form noValidate onSubmit={modal.handleSubmit}>
        <Stack>
          {update.error !== null && (
            <Alert color="red" role="alert">
              {update.error.message}
            </Alert>
          )}
          <Text size="sm" c="dimmed">
            Member #{member.member_id}
          </Text>
          <MemberFields
            joinedAtReadOnly
            form={modal.form}
            pending={update.isPending}
            details={modal.details}
            setDetails={modal.setDetails}
          />
          <Group justify="flex-end">
            <Button
              variant="default"
              disabled={update.isPending}
              onClick={modal.close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={update.isPending}
              disabled={update.isPending}
            >
              Save changes
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

import {
  Alert,
  Button,
  Group,
  Modal,
  ScrollArea,
  Stack,
  Table,
  Text,
} from "@mantine/core";

import type { ArchiveMembersModalProps } from "@/app/database/_components/shared/types";
import type { Member } from "@/lib/api/types";

import {
  countMembers,
  useArchiveMembersModal,
} from "@/app/database/_hooks/useArchiveMembersModal";

function ArchiveMembersTable({
  members,
  failures,
}: {
  members: Member[];
  failures: Map<number, string>;
}) {
  const showStatus = failures.size > 0;

  return (
    <ScrollArea.Autosize mah={320}>
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>ID</Table.Th>
            <Table.Th>Name</Table.Th>
            <Table.Th>Email</Table.Th>
            {showStatus && <Table.Th>Status</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {members.map((member) => (
            <Table.Tr key={member.member_id}>
              <Table.Td>{member.member_id}</Table.Td>
              <Table.Td>
                {member.first_name} {member.last_name}
              </Table.Td>
              <Table.Td>{member.email}</Table.Td>
              {showStatus && (
                <Table.Td c="red">{failures.get(member.member_id)}</Table.Td>
              )}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea.Autosize>
  );
}

export function ArchiveMembersModal(props: ArchiveMembersModalProps) {
  const { members } = props;
  const { archive, failures, confirm, close } = useArchiveMembersModal(props);

  return (
    <Modal
      opened
      onClose={close}
      title="Are you sure?"
      centered
      size="lg"
      closeOnClickOutside={!archive.isPending}
      closeOnEscape={!archive.isPending}
      withCloseButton={!archive.isPending}
    >
      <Stack>
        <Text>
          <Text span fw={700}>
            {countMembers(members.length)}
          </Text>{" "}
          will be removed from the active members list. Their records will be
          archived and retained.
        </Text>
        <ArchiveMembersTable members={members} failures={failures} />
        {(archive.error !== null || failures.size > 0) && (
          <Alert color="red" role="alert">
            {archive.error?.message ??
              `${countMembers(failures.size)} could not be archived.`}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button
            variant="default"
            disabled={archive.isPending}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            color="red"
            loading={archive.isPending}
            disabled={archive.isPending}
            onClick={confirm}
          >
            Confirm
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

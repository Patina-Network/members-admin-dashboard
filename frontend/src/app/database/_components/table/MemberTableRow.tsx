import { Badge, Button, Checkbox, Table } from "@mantine/core";

import type { MemberTableRowProps } from "@/app/database/_components/shared/types";

import { display } from "@/app/database/_components/shared/display";
import {
  googlerLabel,
  isGoogler,
} from "@/app/database/_components/shared/googler";
import { roleLabels } from "@/app/database/_components/shared/memberRoles";
import { MemberDetailsRow } from "@/app/database/_components/table/MemberDetailsRow";

export function MemberTableRow({
  member,
  expanded,
  selected,
  onSelect,
  onToggle,
  onEdit,
  onArchive,
}: MemberTableRowProps) {
  const googler = isGoogler(member);
  const roles = (member.roles ?? []).map((role) => roleLabels[role]).join(", ");

  return (
    <>
      <Table.Tr>
        <Table.Td>
          <Checkbox
            aria-label={`Select member ${member.member_id}`}
            checked={selected}
            onChange={(event) => {
              onSelect(event.currentTarget.checked);
            }}
          />
        </Table.Td>
        <Table.Td>{member.member_id}</Table.Td>
        <Table.Td>{member.email}</Table.Td>
        <Table.Td>{member.first_name}</Table.Td>
        <Table.Td>{member.last_name}</Table.Td>
        <Table.Td>{display(member.discord_username)}</Table.Td>
        <Table.Td>
          {googler && roles === "" ? null : display(roles)}
          {googler && (
            <Badge ml={roles === "" ? 0 : "xs"} variant="light">
              {googlerLabel}
            </Badge>
          )}
        </Table.Td>
        <Table.Td>
          <Button
            variant="subtle"
            size="xs"
            aria-label={`${expanded ? "Hide" : "Show"} additional info for member ${member.member_id}`}
            aria-controls={`member-details-${member.member_id}`}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            {expanded ? "See less" : "See more"}
          </Button>
        </Table.Td>
        <Table.Td>
          <Button
            variant="light"
            size="xs"
            aria-label={`Edit member ${member.member_id}`}
            onClick={() => {
              onEdit(member);
            }}
          >
            Edit
          </Button>
          <Button
            variant="light"
            color="red"
            size="xs"
            ml="xs"
            aria-label={`Archive member ${member.member_id}`}
            onClick={() => {
              onArchive(member);
            }}
          >
            Archive
          </Button>
        </Table.Td>
      </Table.Tr>
      {expanded && <MemberDetailsRow member={member} />}
    </>
  );
}

import {
  Checkbox,
  Group,
  Pagination,
  Skeleton,
  Table,
  Text,
} from "@mantine/core";

import type { MemberActions } from "@/app/database/_hooks/useMemberActions";
import type { MemberTable } from "@/app/database/_hooks/useMemberTable";

import { MembersTableSkeleton } from "@/app/database/_components/table/MembersTableSkeleton";
import { MemberTableRow } from "@/app/database/_components/table/MemberTableRow";
import { membersPerPage } from "@/lib/api/queries/members";

const columnLabels = [
  "ID",
  "Email",
  "First name",
  "Last name",
  "Discord",
  "Roles",
  "Additional info",
  "Actions",
];

function emptyMessage(table: MemberTable) {
  if (table.members.isError) {
    return "Member list unavailable";
  }

  if (table.hasSearch) {
    return "No members match your search";
  }

  return table.roles.length > 0 ?
      "No members match these filters"
    : "Members will appear here";
}

function SelectPageCheckbox({
  table,
  actions,
}: {
  table: MemberTable;
  actions: MemberActions;
}) {
  const { visibleMembers } = table;
  const pageSelected =
    visibleMembers.length > 0 &&
    actions.selectedOnPage === visibleMembers.length;

  return (
    <Checkbox
      aria-label="Select all members on this page"
      checked={pageSelected}
      indeterminate={actions.selectedOnPage > 0 && !pageSelected}
      disabled={visibleMembers.length === 0}
      onChange={(event) => {
        actions.select(visibleMembers, event.currentTarget.checked);
      }}
    />
  );
}

export function MembersTable({
  table,
  actions,
}: {
  table: MemberTable;
  actions: MemberActions;
}) {
  return (
    <Table.ScrollContainer minWidth={900} type="native">
      <Table striped withRowBorders={false} verticalSpacing="md">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>
              <SelectPageCheckbox table={table} actions={actions} />
            </Table.Th>
            {columnLabels.map((label) => (
              <Table.Th key={label}>{label}</Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody aria-busy={table.loading}>
          {table.loading && <MembersTableSkeleton rows={membersPerPage} />}
          {table.visibleMembers.map((member) => (
            <MemberTableRow
              key={member.member_id}
              member={member}
              expanded={actions.expandedId === member.member_id}
              selected={actions.isSelected(member.member_id)}
              onSelect={(selected) => {
                actions.select([member], selected);
              }}
              onToggle={() => {
                actions.toggleExpanded(member.member_id);
              }}
              onEdit={actions.setEditing}
              onArchive={(target) => {
                actions.setArchiving([target]);
              }}
            />
          ))}
          {!table.loading && table.matchingCount === 0 && (
            <Table.Tr>
              <Table.Td colSpan={9}>
                <Text fw={500} ta="center">
                  {emptyMessage(table)}
                </Text>
              </Table.Td>
            </Table.Tr>
          )}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

export function MembersPagination({
  table,
  onPageChange,
}: {
  table: MemberTable;
  onPageChange: (page: number) => void;
}) {
  return (
    <Group justify="center" mt="md">
      <Skeleton
        visible={table.loading}
        {...(table.loading && { height: 32 })}
        width={table.loading ? 180 : "auto"}
      >
        <Pagination
          total={table.pageCount}
          value={table.currentPage}
          onChange={onPageChange}
          disabled={table.loading || table.pageCount === 1}
        />
      </Skeleton>
    </Group>
  );
}

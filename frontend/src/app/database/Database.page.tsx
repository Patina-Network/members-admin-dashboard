import { useDisclosure } from "@mantine/hooks";

import { AddMembersModal } from "@/app/database/_components/forms/AddMembersModal";
import { ArchiveMembersModal } from "@/app/database/_components/forms/ArchiveMembersModal";
import { EditMemberModal } from "@/app/database/_components/forms/EditMemberModal";
import {
  DatabaseHeader,
  MatchingCount,
} from "@/app/database/_components/table/DatabaseHeader";
import { MemberSearch } from "@/app/database/_components/table/MemberSearch";
import { MembersStatus } from "@/app/database/_components/table/MembersStatus";
import {
  MembersPagination,
  MembersTable,
} from "@/app/database/_components/table/MembersTable";
import { SelectionBar } from "@/app/database/_components/table/SelectionBar";
import { useMemberActions } from "@/app/database/_hooks/useMemberActions";
import { useMemberTable } from "@/app/database/_hooks/useMemberTable";

export function DatabasePage() {
  const [adding, { open: openAdd, close: closeAdd }] = useDisclosure(false);
  const table = useMemberTable();
  const actions = useMemberActions(table.visibleMembers);

  return (
    <>
      <DatabaseHeader
        table={table}
        onAdd={openAdd}
        onFiltersChange={(filters) => {
          table.setFilters(filters);
          actions.collapse();
        }}
      />
      <MemberSearch
        search={table.search}
        onSearch={(value) => {
          table.setSearch(value);
          actions.collapse();
        }}
      />
      <MatchingCount table={table} />
      <AddMembersModal
        opened={adding}
        onClose={closeAdd}
        onCreated={table.showCreatedMember}
      />
      {actions.editing !== null && (
        <EditMemberModal
          key={actions.editing.member_id}
          member={actions.editing}
          onClose={() => {
            actions.setEditing(null);
          }}
        />
      )}
      {actions.archiving.length > 0 && (
        <ArchiveMembersModal
          members={actions.archiving}
          onArchived={actions.archived}
          onClose={() => {
            actions.setArchiving([]);
          }}
        />
      )}
      <SelectionBar actions={actions} />
      <MembersStatus table={table} />
      <MembersTable table={table} actions={actions} />
      <MembersPagination
        table={table}
        onPageChange={(page) => {
          table.setPage(page);
          actions.collapse();
        }}
      />
    </>
  );
}

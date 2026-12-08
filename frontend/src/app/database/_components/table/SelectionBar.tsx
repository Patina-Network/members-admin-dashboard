import { Button, Group, Text } from "@mantine/core";

import type { MemberActions } from "@/app/database/_hooks/useMemberActions";

export function SelectionBar({ actions }: { actions: MemberActions }) {
  const { selectedMembers, selectedOnPage } = actions;
  const count = selectedMembers.length;
  const hiddenSelected = count - selectedOnPage;

  if (count === 0) {
    return null;
  }

  return (
    <Group mb="sm" gap="sm">
      <Text size="sm" role="status">
        {count} {count === 1 ? "member" : "members"} selected
        {hiddenSelected > 0 && ` (${hiddenSelected} not on this page)`}
      </Text>
      <Button
        color="red"
        size="xs"
        onClick={() => {
          actions.setArchiving(selectedMembers);
        }}
      >
        Archive selected
      </Button>
      <Button variant="subtle" size="xs" onClick={actions.clearSelection}>
        Clear selection
      </Button>
    </Group>
  );
}

import {
  Box,
  Button,
  Group,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";

import type { MemberTable } from "@/app/database/_hooks/useMemberTable";

import { RoleFilter } from "@/app/database/_components/table/RoleFilter";

function plural(count: number, noun: string) {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}

export function DatabaseHeader({
  table,
  onAdd,
  onFiltersChange,
}: {
  table: MemberTable;
  onAdd: () => void;
  onFiltersChange: (roles: string[]) => void;
}) {
  const total = table.members.data?.total;

  return (
    <Group justify="space-between" mb="md">
      <Box>
        <Title order={2}>Database</Title>
        <Skeleton visible={table.loading} width={table.loading ? 110 : "auto"}>
          <Text c="dimmed">
            {total === undefined ? "— members" : plural(total, "member")}
          </Text>
        </Skeleton>
      </Box>
      <Stack gap="xs">
        <Button type="button" onClick={onAdd}>
          Add
        </Button>
        <RoleFilter roles={table.roles} onChange={onFiltersChange} />
      </Stack>
    </Group>
  );
}

export function MatchingCount({ table }: { table: MemberTable }) {
  const filtered = table.hasSearch || table.roles.length > 0;

  if (!filtered || table.members.data === undefined || table.loading) {
    return null;
  }

  return (
    <Text size="sm" c="dimmed" mb="sm" role="status">
      {plural(table.matchingCount, "matching member")}
    </Text>
  );
}

import { Button, Checkbox, Popover, Stack } from "@mantine/core";

import type { RoleFilterProps } from "@/app/database/_components/shared/types";

import { roleOptions } from "@/app/database/_components/shared/memberRoles";

export function RoleFilter({ roles, onChange }: RoleFilterProps) {
  return (
    <Popover position="bottom-end" shadow="md">
      <Popover.Target>
        <Button type="button" variant="default">
          Filters
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Checkbox.Group label="Roles" value={roles} onChange={onChange}>
          <Stack gap="xs" mt="xs">
            {roleOptions.map(({ value, label }) => (
              <Checkbox key={value} value={value} label={label} />
            ))}
          </Stack>
        </Checkbox.Group>
      </Popover.Dropdown>
    </Popover>
  );
}

import {
  Button,
  Checkbox,
  Group,
  Popover,
  SimpleGrid,
  Stack,
} from "@mantine/core";

import type { FilterMenuProps } from "@/app/database/_components/shared/types";

import { googlerLabel } from "@/app/database/_components/shared/googler";
import { noFilters } from "@/app/database/_components/shared/memberFilters";
import {
  genderOptions,
  isGender,
} from "@/app/database/_components/shared/memberGender";
import {
  isMemberRole,
  roleOptions,
} from "@/app/database/_components/shared/memberRoles";
import { AgeFilter } from "@/app/database/_components/table/AgeFilter";
import { CareerFilter } from "@/app/database/_components/table/CareerFilter";

export function FilterMenu({ filters, onChange }: FilterMenuProps) {
  return (
    <Popover position="bottom-end" shadow="md" width="min(90vw, 34rem)">
      <Popover.Target>
        <Button type="button" variant="default">
          Filters
        </Button>
      </Popover.Target>
      <Popover.Dropdown p="lg">
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="xl">
          <Stack>
            <Checkbox.Group
              label="Roles"
              value={filters.roles}
              onChange={(roles) => {
                onChange({ ...filters, roles: roles.filter(isMemberRole) });
              }}
            >
              <Stack gap="xs" mt="xs">
                {roleOptions.map(({ value, label }) => (
                  <Checkbox key={value} value={value} label={label} />
                ))}
              </Stack>
            </Checkbox.Group>
            <Checkbox
              label={googlerLabel}
              checked={filters.googler}
              onChange={(event) => {
                onChange({ ...filters, googler: event.currentTarget.checked });
              }}
            />
            <AgeFilter
              ageGroup={filters.ageGroup}
              onChange={(ageGroup) => {
                onChange({ ...filters, ageGroup });
              }}
            />
          </Stack>
          <Stack>
            <Checkbox.Group
              label="Gender"
              value={filters.genders}
              onChange={(genders) => {
                onChange({ ...filters, genders: genders.filter(isGender) });
              }}
            >
              <Stack gap="xs" mt="xs">
                {genderOptions.map(({ value, label }) => (
                  <Checkbox key={value} value={value} label={label} />
                ))}
              </Stack>
            </Checkbox.Group>
            <CareerFilter
              careers={filters.careers}
              onChange={(careers) => {
                onChange({ ...filters, careers });
              }}
            />
          </Stack>
        </SimpleGrid>
        <Group justify="flex-end" mt="lg">
          <Button
            type="button"
            color="red"
            onClick={() => {
              onChange(noFilters);
            }}
          >
            Clear filters
          </Button>
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
}

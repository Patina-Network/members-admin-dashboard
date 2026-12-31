import { Button, Checkbox, Popover, Stack, TextInput } from "@mantine/core";

import type { FilterMenuProps } from "@/app/database/_components/shared/types";

import { googlerLabel } from "@/app/database/_components/shared/googler";
import {
  genderOptions,
  isGender,
} from "@/app/database/_components/shared/memberGender";
import {
  isMemberRole,
  roleOptions,
} from "@/app/database/_components/shared/memberRoles";
import {
  isReversedBirthYearRange,
  validateBirthYearFilter,
} from "@/app/database/_components/shared/memberValidation";

export function FilterMenu({ filters, onChange }: FilterMenuProps) {
  const reversed = isReversedBirthYearRange(
    filters.minBirthYear,
    filters.maxBirthYear,
  );

  return (
    <Popover position="bottom-end" shadow="md">
      <Popover.Target>
        <Button type="button" variant="default">
          Filters
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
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
          <TextInput
            label="Born from"
            error={validateBirthYearFilter(filters.minBirthYear)}
            inputMode="numeric"
            value={filters.minBirthYear}
            onChange={(event) => {
              onChange({ ...filters, minBirthYear: event.currentTarget.value });
            }}
          />
          <TextInput
            label="Born to"
            error={
              reversed ?
                "Must not be before Born from"
              : validateBirthYearFilter(filters.maxBirthYear)
            }
            inputMode="numeric"
            value={filters.maxBirthYear}
            onChange={(event) => {
              onChange({ ...filters, maxBirthYear: event.currentTarget.value });
            }}
          />
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

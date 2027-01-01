import { SimpleGrid, TextInput } from "@mantine/core";

import type { FilterMenuProps } from "@/app/database/_components/shared/types";

import {
  isReversedBirthYearRange,
  validateBirthYearFilter,
} from "@/app/database/_components/shared/memberValidation";

export function BirthYearFilter({ filters, onChange }: FilterMenuProps) {
  const reversed = isReversedBirthYearRange(
    filters.minBirthYear,
    filters.maxBirthYear,
  );

  return (
    <SimpleGrid cols={2} spacing="sm">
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
    </SimpleGrid>
  );
}

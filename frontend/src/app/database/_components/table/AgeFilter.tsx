import { Radio, Stack } from "@mantine/core";

import type { AgeFilterProps } from "@/app/database/_components/shared/types";

import {
  ageGroupOptions,
  parseAgeGroup,
} from "@/app/database/_components/shared/memberAge";

const anyAge = "any";

export function AgeFilter({ ageGroup, onChange }: AgeFilterProps) {
  return (
    <Radio.Group
      label="Age this year"
      value={ageGroup ?? anyAge}
      onChange={(value) => {
        onChange(parseAgeGroup(value));
      }}
    >
      <Stack gap="xs" mt="xs">
        <Radio value={anyAge} label="Any age" />
        {ageGroupOptions.map(({ value, label }) => (
          <Radio key={value} value={value} label={label} />
        ))}
      </Stack>
    </Radio.Group>
  );
}

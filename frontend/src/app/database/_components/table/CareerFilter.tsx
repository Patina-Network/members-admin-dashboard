import { Checkbox, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useState } from "react";

import type { CareerFilterProps } from "@/app/database/_components/shared/types";

import {
  careerKeys,
  careerOptions,
  careersWithKeys,
} from "@/app/database/_components/shared/memberCareers";
import { useCareerOptionsQuery } from "@/lib/api/queries/suggestions";

export function CareerFilter({ careers, onChange }: CareerFilterProps) {
  const [search, setSearch] = useState("");
  const [query] = useDebouncedValue(search.trim(), 250);
  const {
    data = [],
    isError,
    isPending,
    isPlaceholderData,
  } = useCareerOptionsQuery(query);
  const storedCareers = [...new Set([...data, ...careers])];
  const loading = isPending || isPlaceholderData;

  return (
    <Checkbox.Group
      label="Career"
      value={careerKeys(careers)}
      onChange={(keys) => {
        onChange(careersWithKeys(storedCareers, keys));
      }}
    >
      <TextInput
        type="search"
        aria-label="Search careers"
        placeholder="Search careers"
        size="xs"
        mt="xs"
        value={search}
        onChange={(event) => {
          setSearch(event.currentTarget.value);
        }}
      />
      <ScrollArea.Autosize mah="25vh" mt="xs" type="auto" offsetScrollbars>
        <Stack gap="xs">
          {careerOptions(storedCareers).map(({ value, label }) => (
            <Checkbox key={value} value={value} label={label} />
          ))}
          {isError && (
            <Text size="sm" c="red" role="alert">
              Couldn&apos;t load careers
            </Text>
          )}
          {!isError && data.length === 0 && (
            <Text size="sm" c="dimmed">
              {loading ? "Loading careers" : "No careers found"}
            </Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Checkbox.Group>
  );
}

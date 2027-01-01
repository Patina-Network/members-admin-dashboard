import { Checkbox, ScrollArea, Stack, Text } from "@mantine/core";

import type { CareerFilterProps } from "@/app/database/_components/shared/types";

import { useOptionalSuggestionsQuery } from "@/lib/api/queries/suggestions";

const maxCareers = 50;

function capitalizeFirst(career: string) {
  return career.charAt(0).toUpperCase() + career.slice(1);
}

export function CareerFilter({ careers, onChange }: CareerFilterProps) {
  const { data = [], isPending } = useOptionalSuggestionsQuery(
    "careers",
    "",
    true,
    maxCareers,
  );
  const storedCareers = [...new Set([...data, ...careers])];
  const labels = [...new Set(storedCareers.map(capitalizeFirst))].sort((a, b) =>
    a.localeCompare(b),
  );
  const selectedLabels = [...new Set(careers.map(capitalizeFirst))];

  const selectLabels = (selected: string[]) => {
    onChange(
      storedCareers.filter((career) =>
        selected.includes(capitalizeFirst(career)),
      ),
    );
  };

  return (
    <Checkbox.Group
      label="Career"
      value={selectedLabels}
      onChange={selectLabels}
    >
      <ScrollArea.Autosize mah="25vh" mt="xs" type="auto" offsetScrollbars>
        <Stack gap="xs">
          {labels.map((label) => (
            <Checkbox key={label} value={label} label={label} />
          ))}
          {labels.length === 0 && (
            <Text size="sm" c="dimmed">
              {isPending ? "Loading careers" : "No careers found"}
            </Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Checkbox.Group>
  );
}

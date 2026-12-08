import { Badge, Checkbox, Group, Stack, Text } from "@mantine/core";

import type { BulkImport } from "@/app/database/_hooks/useBulkImport";

export function BulkPreviewSummary({
  bulk,
  settled,
}: {
  bulk: BulkImport;
  settled: boolean;
}) {
  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-start">
        <Text size="sm" c="dimmed" style={{ overflowWrap: "anywhere" }}>
          File name: {bulk.fileName}
        </Text>
        {bulk.phase === "done" && (
          <Group gap="xs">
            {bulk.tallies.map(({ label, count, color }) => (
              <Badge key={label} color={color}>
                {count} {label}
              </Badge>
            ))}
          </Group>
        )}
      </Group>
      <Text size="sm" role="status" aria-live="polite">
        {bulk.status}
      </Text>
      {!settled && (
        <>
          <Checkbox
            label="Update existing members"
            description="Rows whose email already exists update that member: names and filled-in cells overwrite stored values, blank cells keep them."
            checked={bulk.upsert}
            onChange={(event) => {
              bulk.setUpsert(event.currentTarget.checked);
            }}
            disabled={bulk.phase === "pending"}
          />
          <Text size="xs" c="dimmed">
            Please review all fields, scroll horizontally for optional columns.
          </Text>
        </>
      )}
    </Stack>
  );
}

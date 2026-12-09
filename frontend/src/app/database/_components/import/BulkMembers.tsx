import { Alert, Button, Group, Stack } from "@mantine/core";

import type { BulkMembersProps } from "@/app/database/_components/shared/types";

import { BulkPreviewSummary } from "@/app/database/_components/import/BulkPreviewSummary";
import { BulkPreviewTable } from "@/app/database/_components/import/BulkPreviewTable";
import { CsvUpload } from "@/app/database/_components/import/CsvUpload";
import { useBulkImport } from "@/app/database/_hooks/useBulkImport";

export function BulkMembers({ onBack, onPending }: BulkMembersProps) {
  const bulk = useBulkImport(onPending);
  const pending = bulk.phase === "pending";
  const settled = bulk.phase === "done" || bulk.phase === "unconfirmed";

  return (
    <Stack gap="md">
      {bulk.alert !== null && (
        <Alert color="red" title={bulk.alert.title} role="alert">
          {bulk.alert.message}
        </Alert>
      )}
      {bulk.rows.length === 0 ?
        <CsvUpload
          reading={bulk.reading}
          onDrop={bulk.upload}
          onReject={bulk.rejectFile}
          onBack={onBack}
        />
      : <>
          <BulkPreviewSummary bulk={bulk} settled={settled} />
          <BulkPreviewTable bulk={bulk} />
          <Group justify="flex-end">
            <Button variant="default" onClick={bulk.reset} disabled={pending}>
              {settled ? "Back to upload" : "Cancel"}
            </Button>
            {!settled && (
              <Button
                onClick={bulk.submit}
                loading={pending}
                disabled={pending}
              >
                Import
              </Button>
            )}
          </Group>
        </>
      }
    </Stack>
  );
}

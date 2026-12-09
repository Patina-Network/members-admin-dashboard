import { useState } from "react";

import type { CsvMemberRow } from "@/app/database/_components/shared/types";

import {
  bulkImportAlert,
  bulkImportPhase,
  bulkStatusMessage,
  countOutcomes,
  previewColumnsFor,
  rowStatusFor,
} from "@/app/database/_components/import/bulkStatus";
import { parseMembersCsv } from "@/app/database/_components/import/csv";
import { useBulkImportMembersMutation } from "@/lib/api/queries/members";
import { useNotifyChange } from "@/lib/hooks/useNotifyChange";

type CsvFile = {
  rows: CsvMemberRow[];
  fileName: string;
  csvError: string;
  reading: boolean;
};

const noFile: CsvFile = {
  rows: [],
  fileName: "",
  csvError: "",
  reading: false,
};

const rejectedFileMessage =
  "Choose one .csv file of 1 MB or less. Split larger files into smaller imports.";

function useCsvFile() {
  const [file, setFile] = useState<CsvFile>(noFile);

  const read = async (selected: File) => {
    setFile((current) => ({ ...current, reading: true, csvError: "" }));

    try {
      const rows = parseMembersCsv(await selected.text());

      setFile({ rows, fileName: selected.name, csvError: "", reading: false });
    } catch (cause) {
      const csvError =
        cause instanceof Error ? cause.message : "Unable to read CSV.";

      setFile((current) => ({ ...current, csvError, reading: false }));
    }
  };

  return {
    ...file,
    upload: ([selected]: File[]) => {
      if (selected !== undefined) {
        void read(selected);
      }
    },
    rejectFile: () => {
      setFile((current) => ({ ...current, csvError: rejectedFileMessage }));
    },
    clear: () => {
      setFile(noFile);
    },
  };
}

export function useBulkImport(onPending: (pending: boolean) => void) {
  const file = useCsvFile();
  const mutation = useBulkImportMembersMutation();
  const [choices, setChoices] = useState({
    upsert: false,
    submitRequested: false,
  });

  const keepModalOpen = file.reading || mutation.isPending;

  useNotifyChange(keepModalOpen, onPending);

  const results = mutation.data?.results ?? [];
  const tallies = countOutcomes(results);
  const phase = bulkImportPhase(
    mutation.data !== undefined,
    mutation.error !== null,
    choices.submitRequested,
  );

  return {
    rows: file.rows,
    fileName: file.fileName,
    reading: file.reading,
    upsert: choices.upsert,
    phase,
    tallies,
    alert: bulkImportAlert(file.csvError, mutation.error),
    status: bulkStatusMessage(phase, file.rows.length, tallies),
    previewColumns: previewColumnsFor(file.rows),
    rowStatus: rowStatusFor(results, phase),
    upload: file.upload,
    rejectFile: file.rejectFile,
    setUpsert: (upsert: boolean) => {
      setChoices((current) => ({ ...current, upsert }));
    },
    submit: () => {
      setChoices((current) => ({ ...current, submitRequested: true }));
      mutation.mutate({
        members: file.rows.map((row) => row.member),
        mode: choices.upsert ? "upsert" : "create",
      });
    },
    reset: () => {
      setChoices((current) => ({ ...current, submitRequested: false }));
      file.clear();
      mutation.reset();
    },
  };
}
export type BulkImport = ReturnType<typeof useBulkImport>;

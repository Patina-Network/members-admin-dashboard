import type {
  BulkImportPhase,
  BulkRowStatus,
  CsvMemberRow,
} from "@/app/database/_components/shared/types";
import type { BulkResult } from "@/lib/api/types";

import {
  optionalColumns,
  requiredColumns,
} from "@/app/database/_components/import/csv";

type Outcome = BulkResult["outcome"];

export type OutcomeTally = { label: string; color: string; count: number };

const outcomeStyles: Record<
  Outcome,
  { label: string; tally: string; color: string }
> = {
  created: { label: "Added", tally: "added", color: "green" },
  updated: { label: "Updated", tally: "updated", color: "blue" },
  unchanged: { label: "Unchanged", tally: "unchanged", color: "gray" },
  failed: { label: "Failed", tally: "failed", color: "red" },
};

const unreportedRowLabels: Record<BulkImportPhase, string> = {
  ready: "Ready",
  pending: "Importing…",
  done: "Unconfirmed",
  unconfirmed: "Unconfirmed",
};

export function bulkImportPhase(
  hasResults: boolean,
  failed: boolean,
  submitRequested: boolean,
): BulkImportPhase {
  if (hasResults) {
    return "done";
  }

  if (failed) {
    return "unconfirmed";
  }

  return submitRequested ? "pending" : "ready";
}

export function rowStatusFor(results: BulkResult[], phase: BulkImportPhase) {
  const resultsByRow = new Map(results.map((result) => [result.index, result]));

  return (index: number): BulkRowStatus => {
    const result = resultsByRow.get(index);

    if (result === undefined) {
      return { label: unreportedRowLabels[phase], color: "dimmed" };
    }

    const { label, color } = outcomeStyles[result.outcome];

    return { label: result.outcome === "failed" ? result.error : label, color };
  };
}

export function countOutcomes(results: BulkResult[]): OutcomeTally[] {
  return Object.entries(outcomeStyles)
    .map(([outcome, { tally, color }]) => ({
      label: tally,
      color,
      count: results.filter((result) => result.outcome === outcome).length,
    }))
    .filter(({ count }) => count > 0);
}

export function bulkStatusMessage(
  phase: BulkImportPhase,
  rowCount: number,
  tallies: OutcomeTally[],
) {
  return {
    ready: `Ready to import ${rowCount} members. Click "Import" to confirm.`,
    pending: "Importing members… Please keep this window open.",
    done: tallies.map(({ count, label }) => `${count} ${label}`).join(", "),
    unconfirmed:
      "Results are unconfirmed. Refresh the member table before retrying.",
  }[phase];
}

export function bulkImportAlert(csvError: string, importError: Error | null) {
  if (csvError !== "") {
    return { title: "Check your CSV", message: csvError };
  }

  if (importError !== null) {
    return {
      title: "Import could not be confirmed",
      message: importError.message,
    };
  }

  return null;
}

export function previewColumnsFor(rows: CsvMemberRow[]) {
  return [
    ...requiredColumns,
    ...optionalColumns.filter((column) =>
      rows.some(
        ({ member }) => member[column] !== null && member[column] !== undefined,
      ),
    ),
  ];
}

import { Table, Text } from "@mantine/core";

import type { BulkImport } from "@/app/database/_hooks/useBulkImport";
import type { NewMember } from "@/lib/api/types";

import { display } from "@/app/database/_components/shared/display";

function cellText(value: NewMember[keyof NewMember]) {
  if (Array.isArray(value)) {
    return value.join(", ");
  }

  return value?.toString() ?? null;
}

export function BulkPreviewTable({ bulk }: { bulk: BulkImport }) {
  return (
    <Table.ScrollContainer
      minWidth={Math.max(650, bulk.previewColumns.length * 150 + 180)}
      mah={360}
      type="native"
    >
      <Table striped highlightOnHover withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>CSV row</Table.Th>
            <Table.Th>Result</Table.Th>
            {bulk.previewColumns.map((column) => (
              <Table.Th key={column}>{column}</Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {bulk.rows.map(({ member, sourceRow }, index) => {
            const { label, color } = bulk.rowStatus(index);

            return (
              <Table.Tr key={sourceRow}>
                <Table.Td>{sourceRow}</Table.Td>
                <Table.Td>
                  <Text size="sm" c={color}>
                    {label}
                  </Text>
                </Table.Td>
                {bulk.previewColumns.map((column) => {
                  const text = cellText(member[column]);

                  return (
                    <Table.Td key={column}>
                      <Text
                        size="sm"
                        maw={240}
                        lineClamp={2}
                        {...(text !== null && { title: text })}
                      >
                        {display(text)}
                      </Text>
                    </Table.Td>
                  );
                })}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

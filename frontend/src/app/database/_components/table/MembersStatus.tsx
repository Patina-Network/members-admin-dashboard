import { Alert, Button, Text } from "@mantine/core";

import type { MemberTable } from "@/app/database/_hooks/useMemberTable";

export function MembersStatus({ table }: { table: MemberTable }) {
  const { members } = table;
  const hasData = members.data !== undefined;

  return (
    <>
      {members.isError && (
        <Alert
          color="red"
          role="alert"
          mb="md"
          title={
            hasData ? "Unable to refresh members" : "Unable to load members"
          }
        >
          <Text>
            {hasData ?
              "Showing previously loaded members. Please try again."
            : "Please try again to load the member list."}
          </Text>
          <Button
            mt="sm"
            variant="light"
            onClick={() => void members.refetch()}
            loading={members.isFetching}
          >
            Retry
          </Button>
        </Alert>
      )}
      {members.isFetching && hasData && (
        <Text role="status" mb="sm">
          Refreshing members…
        </Text>
      )}
    </>
  );
}

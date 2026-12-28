import { Box, SimpleGrid, Table, Text } from "@mantine/core";

import type { Member } from "@/lib/api/types";

import { communicationLabels } from "@/app/database/_components/shared/communicationMethods";
import { display } from "@/app/database/_components/shared/display";
import { genderLabels } from "@/app/database/_components/shared/memberGender";
import { useMemberDetailsQuery } from "@/lib/api/queries/members";

function detailFields(member: Member): [string, string][] {
  return [
    [
      "Joined at",
      display(
        member.joined_at === null || member.joined_at === undefined ?
          null
        : new Date(member.joined_at).toLocaleString(),
      ),
    ],
    ["Discord ID", display(member.discord_id)],
    ["LinkedIn", display(member.linkedin_username)],
    ["Instagram", display(member.instagram_username)],
    ["Career", display(member.career)],
    ["Company", display(member.company)],
    ["Industry", display(member.industry)],
    ["School", display(member.school)],
    ["Grad date", display(member.grad_date)],
    [
      "Preferred communications",
      display(
        member.preferred_communications
          ?.map((method) => communicationLabels[method])
          .join(", "),
      ),
    ],
    ["Secondary Emails", display(member.secondary_emails?.join(", "))],
    ["Birth Year", display(member.birth_year?.toString())],
    ["Gender", display(member.gender ? genderLabels[member.gender] : null)],
  ];
}

function MemberProfile({ memberId }: { memberId: number }) {
  const query = useMemberDetailsQuery(memberId);

  return (
    <Box mt="xs">
      <Text size="sm" fw={500}>
        Profile notes:
      </Text>
      {query.isPending ?
        <Text size="sm">Loading…</Text>
      : query.isError ?
        <Text size="sm" c="red">
          {query.error.message}
        </Text>
      : <Text
          size="sm"
          style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
        >
          {display(query.data.profile)}
        </Text>
      }
    </Box>
  );
}

export function MemberDetailsRow({ member }: { member: Member }) {
  return (
    <Table.Tr id={`member-details-${member.member_id}`}>
      <Table.Td colSpan={9}>
        <Text fw={500} mb="xs">
          Additional info
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
          {detailFields(member).map(([label, value]) => (
            <Text size="sm" key={label}>
              <Text span fw={500}>
                {label}:{" "}
              </Text>
              {value}
            </Text>
          ))}
        </SimpleGrid>
        <MemberProfile memberId={member.member_id} />
      </Table.Td>
    </Table.Tr>
  );
}

import { Checkbox, Group, Select, SimpleGrid, TextInput } from "@mantine/core";

import type { MemberForm } from "@/app/database/_hooks/useMemberForm";

import { SecondaryEmailsField } from "@/app/database/_components/forms/SecondaryEmailsField";
import { SuggestionField } from "@/app/database/_components/forms/SuggestionField";
import { communicationOptions } from "@/app/database/_components/shared/communicationMethods";
import { genderOptions } from "@/app/database/_components/shared/memberGender";

const textFields = [
  ["discordId", "Discord ID"],
  ["discordUsername", "Discord Username"],
  ["linkedinUsername", "LinkedIn Username"],
  ["instagramUsername", "Instagram Username"],
] as const;

export function AdditionalDetailsFields({
  form,
  pending,
}: {
  form: MemberForm;
  pending: boolean;
}) {
  return (
    <>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {textFields.map(([field, label]) => (
          <TextInput
            key={field}
            {...form.getInputProps(field)}
            label={label}
            disabled={pending}
          />
        ))}
        <SuggestionField
          form={form}
          field="career"
          kind="careers"
          label="Career"
          disabled={pending}
        />
        <SuggestionField
          form={form}
          field="company"
          kind="companies"
          label="Company"
          disabled={pending}
        />
        <SuggestionField
          form={form}
          field="industry"
          kind="industries"
          label="Industry"
          disabled={pending}
        />
        <TextInput
          {...form.getInputProps("school")}
          label="School"
          disabled={pending}
        />
        <TextInput
          {...form.getInputProps("gradDate")}
          label="Grad Date"
          placeholder="e.g. Spring 2028"
          disabled={pending}
        />
        <TextInput
          {...form.getInputProps("birthYear")}
          label="Birth Year"
          placeholder="e.g. 2006"
          disabled={pending}
        />
        <Select
          {...form.getInputProps("gender")}
          label="Gender"
          data={genderOptions}
          clearable
          placeholder="Select gender"
          disabled={pending}
        />
        <SecondaryEmailsField form={form} pending={pending} />
      </SimpleGrid>
      <Checkbox.Group
        {...form.getInputProps("preferredCommunications")}
        label="Preferred Communications"
        mt="sm"
      >
        <Group mt="xs">
          {communicationOptions.map(({ value, label }) => (
            <Checkbox
              key={value}
              value={value}
              label={label}
              disabled={pending}
            />
          ))}
        </Group>
      </Checkbox.Group>
    </>
  );
}

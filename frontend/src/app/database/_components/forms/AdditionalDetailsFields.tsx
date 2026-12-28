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

const suggestionFields = [
  ["career", "careers", "Career"],
  ["company", "companies", "Company"],
  ["industry", "industries", "Industry"],
] as const;

const detailFields = [
  ["school", "School", "e.g. Hunter College"],
  ["gradDate", "Grad Date", "e.g. Spring 2028"],
  ["birthYear", "Birth Year", "e.g. 2006"],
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
        {suggestionFields.map(([field, kind, label]) => (
          <SuggestionField
            key={field}
            form={form}
            field={field}
            kind={kind}
            label={label}
            disabled={pending}
          />
        ))}
        {detailFields.map(([field, label, placeholder]) => (
          <TextInput
            key={field}
            {...form.getInputProps(field)}
            label={label}
            placeholder={placeholder}
            disabled={pending}
          />
        ))}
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

import { Accordion, Checkbox, Group, TextInput, Textarea } from "@mantine/core";

import type { MemberFieldsProps } from "@/app/database/_components/shared/types";

import { AdditionalDetailsFields } from "@/app/database/_components/forms/AdditionalDetailsFields";
import { additionalDetailsSection } from "@/app/database/_components/shared/memberForm";
import { roleOptions } from "@/app/database/_components/shared/memberRoles";

export function MemberFields({
  form,
  joinedAtReadOnly = false,
  pending,
  details,
  setDetails,
}: MemberFieldsProps) {
  return (
    <>
      <TextInput
        {...form.getInputProps("email")}
        label="Email"
        type="email"
        required
        disabled={pending}
      />
      <TextInput
        {...form.getInputProps("firstName")}
        label="First Name"
        required
        disabled={pending}
      />
      <TextInput
        {...form.getInputProps("lastName")}
        label="Last Name"
        required
        disabled={pending}
      />
      <TextInput
        {...form.getInputProps("joinedAt")}
        label="Joined At"
        type="datetime-local"
        readOnly={joinedAtReadOnly}
        disabled={pending}
      />
      <Checkbox.Group {...form.getInputProps("roles")} label="Roles">
        <Group mt="xs">
          {roleOptions.map(({ value, label }) => (
            <Checkbox
              key={value}
              value={value}
              label={label}
              disabled={pending}
            />
          ))}
        </Group>
      </Checkbox.Group>
      <Accordion
        variant="contained"
        radius="md"
        value={details}
        onChange={setDetails}
      >
        <Accordion.Item value={additionalDetailsSection}>
          <Accordion.Control>
            Additional Details: (Social & Professional)
          </Accordion.Control>
          <Accordion.Panel>
            <AdditionalDetailsFields form={form} pending={pending} />
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
      <Textarea
        {...form.getInputProps("profile")}
        label="Profile notes"
        autosize
        minRows={3}
        maxRows={6}
        disabled={pending}
      />
    </>
  );
}

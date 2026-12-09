import {
  ActionIcon,
  Button,
  Group,
  Input,
  Stack,
  TextInput,
} from "@mantine/core";
import { IconX } from "@tabler/icons-react";

import type { MemberForm } from "@/app/database/_hooks/useMemberForm";

export function SecondaryEmailsField({
  form,
  pending,
}: {
  form: MemberForm;
  pending: boolean;
}) {
  const error = form.errors["secondaryEmails"];

  return (
    <Stack gap="xs" style={{ gridColumn: "1 / -1" }}>
      <Input.Label>Secondary Emails</Input.Label>
      {form.values.secondaryEmails.map((_, index) => (
        <Group key={index} gap="xs" wrap="nowrap">
          <TextInput
            {...form.getInputProps(`secondaryEmails.${index}`, {
              withError: false,
            })}
            aria-label={`Secondary email ${index + 1}`}
            type="email"
            disabled={pending}
            style={{ flex: 1 }}
          />
          <ActionIcon
            variant="subtle"
            color="red"
            aria-label={`Remove secondary email ${index + 1}`}
            disabled={pending}
            onClick={() => {
              form.removeListItem("secondaryEmails", index);
            }}
          >
            <IconX size={16} />
          </ActionIcon>
        </Group>
      ))}
      {error !== undefined && error !== null && (
        <Input.Error>{error}</Input.Error>
      )}
      <Button
        variant="subtle"
        size="xs"
        w="fit-content"
        disabled={pending}
        onClick={() => {
          form.insertListItem("secondaryEmails", "");
        }}
      >
        Add secondary email
      </Button>
    </Stack>
  );
}

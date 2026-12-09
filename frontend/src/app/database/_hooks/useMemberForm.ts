import { useForm } from "@mantine/form";

import type { MemberFormValues } from "@/app/database/_components/shared/types";
import type { MemberDetails, NewMember } from "@/lib/api/types";

import {
  changedMemberFields,
  discordInputChanged,
  emptyMemberForm,
  memberFormValidators,
  memberToFormValues,
  toNewMember,
} from "@/app/database/_components/shared/memberForm";

export function useMemberForm(
  initial: Partial<MemberFormValues> = {},
  editing = false,
) {
  const form = useForm<
    MemberFormValues,
    (values: MemberFormValues) => NewMember
  >({
    initialValues: { ...emptyMemberForm, ...initial },
    onValuesChange: (current, previous) => {
      if (discordInputChanged(current, previous)) {
        form.clearFieldError("discordId");
        form.clearFieldError("discordUsername");
      }
    },
    validate: memberFormValidators(editing, initial),
    transformValues: toNewMember,
  });

  return form;
}

export type MemberForm = ReturnType<typeof useMemberForm>;

export function useEditMemberForm(member: MemberDetails) {
  const form = useMemberForm(memberToFormValues(member), true);

  const changedFields = (values: NewMember) =>
    changedMemberFields(
      (field) => form.isDirty(field),
      values,
      member.updated_at,
    );

  return { form, changedFields };
}

import type { FormEvent } from "react";

import { notifications } from "@mantine/notifications";
import { useRef, useState } from "react";

import type { MemberDetails, NewMember } from "@/lib/api/types";

import {
  additionalDetailsSection,
  hasErrorIn,
} from "@/app/database/_components/shared/memberForm";
import { useEditMemberForm } from "@/app/database/_hooks/useMemberForm";
import { useUpdateMemberMutation } from "@/lib/api/queries/members";

const detailFields = [
  "discordId",
  "discordUsername",
  "linkedinUsername",
  "instagramUsername",
  "secondaryEmails",
  "birthYear",
  "gender",
] as const;

export function useEditMemberModal(member: MemberDetails, onClose: () => void) {
  const [details, setDetails] = useState<string | null>(null);
  const { form, changedFields } = useEditMemberForm(member);
  const update = useUpdateMemberMutation();
  const submittingRef = useRef(false);

  const submit = (values: NewMember) => {
    if (submittingRef.current) {
      return;
    }

    submittingRef.current = true;

    update.mutate(
      { memberId: member.member_id, body: changedFields(values) },
      {
        onSuccess: () => {
          notifications.show({ message: "Member updated.", color: "green" });
          onClose();
        },
        onSettled: () => {
          submittingRef.current = false;
        },
      },
    );
  };

  return {
    form,
    update,
    details,
    setDetails,
    close: () => {
      if (!submittingRef.current) {
        onClose();
      }
    },
    handleSubmit: (event: FormEvent<HTMLFormElement>) => {
      form.onSubmit(submit, (errors) => {
        if (hasErrorIn(errors, detailFields)) {
          setDetails(additionalDetailsSection);
        }
      })(event);
    },
  };
}

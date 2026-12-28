import type { FormEvent } from "react";

import { notifications } from "@mantine/notifications";
import { useRef, useState } from "react";

import type { NewMember } from "@/lib/api/types";

import {
  additionalDetailsSection,
  hasErrorIn,
} from "@/app/database/_components/shared/memberForm";
import { useMemberForm } from "@/app/database/_hooks/useMemberForm";
import { useAddMemberMutation } from "@/lib/api/queries/members";

const detailFields = [
  "discordId",
  "discordUsername",
  "linkedinUsername",
  "instagramUsername",
  "career",
  "company",
  "industry",
  "secondaryEmails",
  "birthYear",
  "gender",
] as const;

export function useAddMemberModal(onCreated: () => void, onClose: () => void) {
  const [bulk, setBulk] = useState(false);
  const [bulkPending, setBulkPending] = useState(false);
  const [details, setDetails] = useState<string | null>(null);
  const addMember = useAddMemberMutation();
  const form = useMemberForm();
  const submittingRef = useRef(false);

  const finish = () => {
    onClose();
    setDetails(null);
    form.reset();
    addMember.reset();
  };

  const close = () => {
    if (submittingRef.current || bulkPending) {
      return;
    }

    setBulk(false);
    finish();
  };

  const submit = (values: NewMember) => {
    if (submittingRef.current || bulkPending) {
      return;
    }

    submittingRef.current = true;

    addMember.mutate(values, {
      onSuccess: () => {
        onCreated();
        notifications.show({ message: "Member added.", color: "green" });
        finish();
      },
      onSettled: () => {
        submittingRef.current = false;
      },
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    form.onSubmit(submit, (errors) => {
      if (hasErrorIn(errors, detailFields)) {
        setDetails(additionalDetailsSection);
      }
    })(event);
  };

  return {
    form,
    addMember,
    bulk,
    details,
    setDetails,
    setBulkPending,
    busy: addMember.isPending || bulkPending,
    close,
    handleSubmit,
    showBulk: () => {
      setBulk(true);
    },
    showSingle: () => {
      setBulk(false);
    },
  };
}

export type AddMemberModal = ReturnType<typeof useAddMemberModal>;

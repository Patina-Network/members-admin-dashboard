import { notifications } from "@mantine/notifications";
import { useRef } from "react";

import type { ArchiveMembersModalProps } from "@/app/database/_components/shared/types";

import { useArchiveMembersMutation } from "@/lib/api/queries/members";

export function countMembers(total: number) {
  return `${total} ${total === 1 ? "member" : "members"}`;
}

export function useArchiveMembersModal({
  members,
  onArchived,
  onClose,
}: ArchiveMembersModalProps) {
  const archive = useArchiveMembersMutation();
  const submittingRef = useRef(false);

  const failures = new Map(
    archive.data?.failed.map(({ member_id, error }) => [member_id, error]),
  );

  const confirm = () => {
    if (submittingRef.current) {
      return;
    }

    submittingRef.current = true;

    archive.mutate(
      members.map((member) => member.member_id),
      {
        onSuccess: ({ archived, failed }) => {
          if (archived.length > 0) {
            onArchived(archived);
            notifications.show({
              message: `${countMembers(archived.length)} archived.`,
              color: "green",
            });
          }

          if (failed.length === 0) {
            onClose();
          }
        },
        onSettled: () => {
          submittingRef.current = false;
        },
      },
    );
  };

  return {
    archive,
    failures,
    confirm,
    close: () => {
      if (!submittingRef.current) {
        onClose();
      }
    },
  };
}

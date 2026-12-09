import { useState } from "react";

import type { Member } from "@/lib/api/types";

export function useMemberActions(visibleMembers: Member[]) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [archiving, setArchiving] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Map<number, Member>>(new Map());

  const selectedMembers = [...selected.values()];
  const selectedOnPage = visibleMembers.filter((member) =>
    selected.has(member.member_id),
  ).length;

  const select = (targets: Member[], checked: boolean) => {
    setSelected((current) => {
      const next = new Map(current);

      for (const member of targets) {
        if (checked) {
          next.set(member.member_id, member);
        } else {
          next.delete(member.member_id);
        }
      }

      return next;
    });
  };

  const archived = (memberIds: number[]) => {
    const removed = new Set(memberIds);

    setSelected(
      (current) =>
        new Map([...current].filter(([memberId]) => !removed.has(memberId))),
    );
    setArchiving((current) =>
      current.filter((member) => !removed.has(member.member_id)),
    );
  };

  return {
    expandedId,
    collapse: () => {
      setExpandedId(null);
    },
    toggleExpanded: (memberId: number) => {
      setExpandedId((current) => (current === memberId ? null : memberId));
    },
    editing,
    setEditing,
    archiving,
    setArchiving,
    archived,
    selectedMembers,
    selectedOnPage,
    isSelected: (memberId: number) => selected.has(memberId),
    select,
    clearSelection: () => {
      setSelected(new Map());
    },
  };
}

export type MemberActions = ReturnType<typeof useMemberActions>;

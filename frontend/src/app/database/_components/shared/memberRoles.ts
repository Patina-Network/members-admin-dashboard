import type { MemberRole } from "@/lib/api/types";

export const roleLabels: Record<MemberRole, string> = {
  board: "Board",
  mentor: "Mentor",
  mentee: "Mentee",
  donor: "Donor",
  volunteer: "Volunteer",
  googler: "Googler",
  recruitment_lead: "Recruitment Lead",
};

export const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({
  value,
  label,
}));

export function isMemberRole(value: string): value is MemberRole {
  return Object.hasOwn(roleLabels, value);
}

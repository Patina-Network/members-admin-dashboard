import type { MemberForm } from "@/app/database/_hooks/useMemberForm";
import type {
  CommunicationMethod,
  Gender,
  Member,
  MemberDetails,
  MemberRole,
  NewMember,
} from "@/lib/api/types";

export type AddMembersModalProps = {
  onCreated: () => void;
  opened: boolean;
  onClose: () => void;
};

export type MemberFormValues = {
  email: string;
  firstName: string;
  lastName: string;
  secondaryEmails: string[];
  joinedAt: string;
  discordId: string;
  discordUsername: string;
  linkedinUsername: string;
  instagramUsername: string;
  career: string;
  company: string;
  industry: string;
  school: string;
  gradDate: string;
  preferredCommunications: CommunicationMethod[];
  profile: string;
  roles: MemberRole[];
  birthYear: string;
  gender: Gender | null;
};

export type EditMemberModalProps = {
  member: Member;
  onClose: () => void;
};

export type EditMemberFormProps = {
  member: MemberDetails;
  onClose: () => void;
};

export type MemberFieldsProps = {
  joinedAtReadOnly?: boolean;
  form: MemberForm;
  pending: boolean;
  details: string | null;
  setDetails: (value: string | null) => void;
};

export type ArchiveMembersModalProps = {
  members: Member[];
  onArchived: (memberIds: number[]) => void;
  onClose: () => void;
};

export type AgeGroup = "17-22" | "23-25" | "26-34" | "35-44" | "45-plus";

export type MemberFilters = {
  roles: MemberRole[];
  googler: boolean;
  genders: Gender[];
  careers: string[];
  ageGroup: AgeGroup | null;
};

export type FilterMenuProps = {
  filters: MemberFilters;
  onChange: (filters: MemberFilters) => void;
};

export type AgeFilterProps = {
  ageGroup: AgeGroup | null;
  onChange: (ageGroup: AgeGroup | null) => void;
};

export type CareerFilterProps = {
  careers: string[];
  onChange: (careers: string[]) => void;
};

export type MemberTableRowProps = {
  member: Member;
  expanded: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onToggle: () => void;
  onEdit: (member: Member) => void;
  onArchive: (member: Member) => void;
};

export type BulkMembersProps = {
  onBack: () => void;
  onPending: (pending: boolean) => void;
};

export type CsvMemberRow = {
  sourceRow: number;
  member: NewMember;
};

export type CsvUploadProps = {
  reading: boolean;
  onDrop: (files: File[]) => void;
  onReject: () => void;
  onBack: () => void;
};

export type BulkImportPhase = "ready" | "pending" | "done" | "unconfirmed";

export type BulkRowStatus = { label: string; color: string };

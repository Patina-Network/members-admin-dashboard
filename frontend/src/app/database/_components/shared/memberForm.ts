import type { MemberFormValues } from "@/app/database/_components/shared/types";
import type { MemberDetails, MemberUpdate, NewMember } from "@/lib/api/types";

import {
  validateBirthYear,
  validateDiscordId,
  validateEmail,
  validateJoinedAtInput,
  validateRequired,
  validateSecondaryEmails,
  validateSocialUsername,
} from "@/app/database/_components/shared/memberValidation";

type UpdatableField = Exclude<keyof MemberUpdate, "expected_updated_at">;

export const emptyMemberForm: MemberFormValues = {
  email: "",
  firstName: "",
  lastName: "",
  joinedAt: "",
  discordId: "",
  discordUsername: "",
  linkedinUsername: "",
  instagramUsername: "",
  career: "",
  company: "",
  industry: "",
  school: "",
  gradDate: "",
  preferredCommunications: [],
  profile: "",
  roles: [],
  secondaryEmails: [],
  birthYear: "",
  gender: null,
};

const updatableFields: [keyof MemberFormValues, UpdatableField][] = [
  ["email", "email"],
  ["firstName", "first_name"],
  ["lastName", "last_name"],
  ["secondaryEmails", "secondary_emails"],
  ["discordId", "discord_id"],
  ["discordUsername", "discord_username"],
  ["linkedinUsername", "linkedin_username"],
  ["instagramUsername", "instagram_username"],
  ["career", "career"],
  ["company", "company"],
  ["industry", "industry"],
  ["school", "school"],
  ["gradDate", "grad_date"],
  ["preferredCommunications", "preferred_communications"],
  ["profile", "profile"],
  ["roles", "roles"],
  ["birthYear", "birth_year"],
  ["gender", "gender"],
];

const discordFields = new Set<keyof MemberFormValues>([
  "discordId",
  "discordUsername",
]);

function optionalText(value: string) {
  const trimmed = value.trim();

  return trimmed === "" ? null : trimmed;
}

export function discordInputChanged(
  current: MemberFormValues,
  previous: Partial<MemberFormValues>,
) {
  return (
    current.discordId !== previous.discordId ||
    current.discordUsername !== previous.discordUsername
  );
}

export function memberFormValidators(
  editing: boolean,
  initial: Partial<MemberFormValues>,
) {
  const checkDiscord = (values: MemberFormValues) =>
    !editing || discordInputChanged(values, initial);

  return {
    discordId: (value: string, values: MemberFormValues) =>
      checkDiscord(values) ?
        validateDiscordId(value, values.discordUsername)
      : null,
    discordUsername: (value: string, values: MemberFormValues) =>
      (
        checkDiscord(values) &&
        values.discordId.trim() !== "" &&
        value.trim() === ""
      ) ?
        "Discord username is required with an ID"
      : null,
    linkedinUsername: validateSocialUsername,
    instagramUsername: validateSocialUsername,
    email: validateEmail,
    secondaryEmails: validateSecondaryEmails,
    firstName: validateRequired("First name"),
    lastName: validateRequired("Last name"),
    birthYear: validateBirthYear,
    joinedAt: (value: string) =>
      editing ? null : validateJoinedAtInput(value),
  };
}

export function toNewMember(values: MemberFormValues): NewMember {
  return {
    email: values.email.trim(),
    first_name: values.firstName.trim(),
    last_name: values.lastName.trim(),
    secondary_emails: values.secondaryEmails
      .map((email) => email.trim())
      .filter((email) => email !== ""),
    joined_at:
      values.joinedAt === "" ? null : new Date(values.joinedAt).toISOString(),
    discord_id: optionalText(values.discordId),
    discord_username: optionalText(values.discordUsername),
    linkedin_username: optionalText(values.linkedinUsername),
    instagram_username: optionalText(values.instagramUsername),
    career: optionalText(values.career),
    company: optionalText(values.company),
    industry: optionalText(values.industry),
    school: optionalText(values.school),
    grad_date: optionalText(values.gradDate),
    preferred_communications:
      values.preferredCommunications.length > 0 ?
        values.preferredCommunications
      : null,
    profile: optionalText(values.profile),
    roles: values.roles.length > 0 ? values.roles : null,
    birth_year:
      values.birthYear.trim() === "" ? null : Number(values.birthYear),
    gender: values.gender,
  };
}

function localDateTimeInput(value: string | null | undefined) {
  if (value === null || value === undefined) {
    return "";
  }

  const date = new Date(value);

  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19);
}

export function memberToFormValues(
  member: MemberDetails,
): Partial<MemberFormValues> {
  return {
    email: member.email,
    firstName: member.first_name,
    lastName: member.last_name,
    secondaryEmails: member.secondary_emails ?? [],
    joinedAt: localDateTimeInput(member.joined_at),
    linkedinUsername: member.linkedin_username ?? "",
    instagramUsername: member.instagram_username ?? "",
    career: member.career ?? "",
    company: member.company ?? "",
    industry: member.industry ?? "",
    school: member.school ?? "",
    gradDate: member.grad_date ?? "",
    preferredCommunications: member.preferred_communications ?? [],
    profile: member.profile ?? "",
    roles: member.roles ?? [],
    discordId: member.discord_id ?? "",
    discordUsername: member.discord_username ?? "",
    birthYear: member.birth_year?.toString() ?? "",
    gender: member.gender ?? null,
  };
}

export function changedMemberFields(
  isDirty: (field: keyof MemberFormValues) => boolean,
  values: NewMember,
  updatedAt: string,
): MemberUpdate {
  const discordDirty = [...discordFields].some(isDirty);
  const body: Record<string, unknown> = { expected_updated_at: updatedAt };

  for (const [formField, apiField] of updatableFields) {
    const dirty =
      discordFields.has(formField) ? discordDirty : isDirty(formField);

    if (dirty && values[apiField] !== undefined) {
      body[apiField] = values[apiField];
    }
  }

  return body as MemberUpdate;
}

export const additionalDetailsSection = "additional-details";

export function hasErrorIn(
  errors: Record<string, unknown>,
  fields: readonly (keyof MemberFormValues)[],
) {
  return fields.some(
    (field) => errors[field] !== undefined && errors[field] !== null,
  );
}

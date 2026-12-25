import type { CsvMemberRow } from "@/app/database/_components/shared/types";
import type { BulkMembers, NewMember } from "@/lib/api/types";

import {
  genderOptions,
  isGender,
} from "@/app/database/_components/shared/memberGender";
import {
  isMemberRole,
  roleOptions,
} from "@/app/database/_components/shared/memberRoles";
import {
  validateDiscordId,
  validateEmail,
  validateSocialUsername,
  validateBirthYear,
} from "@/app/database/_components/shared/memberValidation";

export const maxCsvBytes = 1024 * 1024;
export const maxBulkRequestBytes = 2 * 1024 * 1024;
export const maxMembers = 1000;

export const columns = [
  "email",
  "first_name",
  "last_name",
  "joined_at",
  "discord_id",
  "discord_username",
  "linkedin_username",
  "instagram_username",
  "career",
  "company",
  "industry",
  "school",
  "grad_date",
  "profile",
  "roles",
  "secondary_emails",
  "birth_year",
  "gender",
] as const;

export const requiredColumns = columns.slice(0, 3);
export const optionalColumns = columns.slice(3);

type CsvColumn = (typeof columns)[number];

type CsvRecord = { sourceRow: number; values: string[] };

type RawMember = Partial<Record<CsvColumn, string | null>>;

type RowCheck = (member: RawMember) => string | null;

type Tokenizer = {
  records: CsvRecord[];
  row: string[];
  field: string;
  quoted: boolean;
  closed: boolean;
  sourceRow: number;
};

function endField(state: Tokenizer) {
  state.row.push(state.field.trim());
  state.field = "";
  state.closed = false;
}

function endRow(state: Tokenizer) {
  if (state.row.some((value) => value !== "")) {
    state.records.push({ sourceRow: state.sourceRow, values: state.row });
  }

  state.row = [];
  state.sourceRow++;
}

function readQuoted(state: Tokenizer, char: string, next: string | undefined) {
  if (char === '"' && next === '"') {
    state.field += '"';

    return 2;
  }

  if (char === '"') {
    state.quoted = false;
    state.closed = true;
  } else {
    state.field += char;
  }

  return 1;
}

function readUnquoted(
  state: Tokenizer,
  char: string,
  next: string | undefined,
) {
  if (char === '"' && state.field === "" && !state.closed) {
    state.quoted = true;

    return 1;
  }

  if (char === "," || char === "\n" || char === "\r") {
    endField(state);

    if (char !== ",") {
      endRow(state);
    }

    return char === "\r" && next === "\n" ? 2 : 1;
  }

  if (state.closed || char === '"') {
    throw new Error("Malformed CSV quoting.");
  }

  state.field += char;

  return 1;
}

function tokenizeCsv(text: string) {
  const state: Tokenizer = {
    records: [],
    row: [],
    field: "",
    quoted: false,
    closed: false,
    sourceRow: 1,
  };

  let index = 0;

  while (index < text.length) {
    const read = state.quoted ? readQuoted : readUnquoted;

    index += read(state, text.charAt(index), text[index + 1]);
  }

  if (state.quoted) {
    throw new Error("Unclosed quoted CSV field.");
  }

  endField(state);
  endRow(state);

  return state.records;
}

function isCsvColumn(key: string): key is CsvColumn {
  return (columns as readonly string[]).includes(key);
}

function parseHeader(rawHeader: string[] | undefined): CsvColumn[] {
  const header = rawHeader?.map((key) => (key === "role" ? "roles" : key));

  if (
    header === undefined ||
    new Set(header).size !== header.length ||
    !header.every(isCsvColumn) ||
    !requiredColumns.every((key) => header.includes(key))
  ) {
    throw new Error(
      "Include email, first_name, last_name headers and only supported columns.",
    );
  }

  return header;
}

function isFilled(value: string | null | undefined): value is string {
  return typeof value === "string";
}

function splitList(value: string | null | undefined) {
  return (value ?? "")
    .split(";")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function isValidJoinedAt(value: string) {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(
      value,
    );

  if (!match) {
    return false;
  }

  const [, year, month, day] = match;
  const calendarDate = new Date(`${year}-${month}-${day}T00:00:00Z`);
  const timestamp = Date.parse(value);

  return (
    calendarDate.getUTCFullYear() === Number(year) &&
    calendarDate.getUTCMonth() + 1 === Number(month) &&
    calendarDate.getUTCDate() === Number(day) &&
    Number.isFinite(timestamp) &&
    timestamp <= Date.now()
  );
}

const rowChecks: RowCheck[] = [
  (member) =>
    isFilled(member.first_name) && isFilled(member.last_name) ?
      null
    : "First and last names are required.",
  (member) => validateEmail(member.email ?? ""),
  (member) =>
    isFilled(member.joined_at) && !isValidJoinedAt(member.joined_at) ?
      "joined_at must be a valid past ISO date/time with timezone (for example, 2026-01-01T12:00:00Z)."
    : null,
  (member) =>
    isFilled(member.discord_id) === isFilled(member.discord_username) ?
      null
    : "Discord ID and username must be provided together.",
  (member) =>
    validateDiscordId(member.discord_id ?? "", member.discord_username ?? ""),
  (member) => {
    const key = (["linkedin_username", "instagram_username"] as const).find(
      (social) => validateSocialUsername(member[social] ?? "") !== null,
    );

    return key === undefined ? null : (
        `${key}: ${validateSocialUsername(member[key] ?? "")}`
      );
  },
  (member) =>
    splitList(member.roles).every(isMemberRole) ?
      null
    : `roles must be one or more of ${roleOptions.map(({ value }) => value).join(", ")}, separated by semicolons.`,
  (member) => {
    const invalid = splitList(member.secondary_emails).find(
      (email) => validateEmail(email) !== null,
    );

    return invalid === undefined ? null : (
        `secondary_emails: "${invalid}" is not a valid email`
      );
  },
  (member) => {
    const error = validateBirthYear(member.birth_year ?? "");

    return error === null ? null : `birth_year: ${error}`;
  },
  (member) =>
    isFilled(member.gender) && !isGender(member.gender) ?
      `gender must be one of ${genderOptions.map(({ value }) => value).join(", ")}.`
    : null,
];

function toNewMember(raw: RawMember): NewMember {
  const member: Record<string, unknown> = { ...raw };

  if (isFilled(raw.joined_at)) {
    member["joined_at"] = new Date(raw.joined_at).toISOString();
  }

  if (isFilled(raw.roles)) {
    const roles = [...new Set(splitList(raw.roles))];

    member["roles"] = roles.length > 0 ? roles : null;
  }

  if (isFilled(raw.secondary_emails)) {
    const secondaryEmails = splitList(raw.secondary_emails);

    member["secondary_emails"] =
      secondaryEmails.length > 0 ? secondaryEmails : null;
  }

  if (isFilled(raw.birth_year)) {
    member["birth_year"] = Number(raw.birth_year);
  }

  return member as NewMember;
}

function parseRow(header: CsvColumn[], { sourceRow, values }: CsvRecord) {
  if (values.length !== header.length) {
    throw new Error(`Row ${sourceRow}: Column count does not match headers.`);
  }

  const raw: RawMember = Object.fromEntries(
    header.map((key, index) => {
      const value = values[index] ?? "";

      return [key, value === "" ? null : value];
    }),
  );

  for (const check of rowChecks) {
    const error = check(raw);

    if (error !== null) {
      throw new Error(`Row ${sourceRow}: ${error}`);
    }
  }

  return { sourceRow, member: toNewMember(raw) };
}

function assertWithinRequestLimit(rows: CsvMemberRow[]) {
  const largestPossibleRequest: BulkMembers = {
    members: rows.map((row) => row.member),
    mode: "upsert",
  };

  const bytes = new TextEncoder().encode(
    JSON.stringify(largestPossibleRequest),
  ).length;

  if (bytes > maxBulkRequestBytes) {
    throw new Error(
      "This CSV expands beyond the import size limit. Split it into smaller files or shorten long text fields.",
    );
  }
}

export function parseMembersCsv(text: string): CsvMemberRow[] {
  if (new TextEncoder().encode(text).length > maxCsvBytes) {
    throw new Error(
      "Choose a CSV file of 1 MB or less. Split larger files into smaller imports.",
    );
  }

  const records = tokenizeCsv(text.replace(/^\uFEFF/, ""));
  const header = parseHeader(records.shift()?.values);

  if (records.length === 0 || records.length > maxMembers) {
    throw new Error("Upload between 1 and 1,000 members.");
  }

  const rows = records.map((record) => parseRow(header, record));

  assertWithinRequestLimit(rows);

  return rows;
}

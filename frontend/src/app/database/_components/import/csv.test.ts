import { describe, expect, it } from "vitest";

import {
  maxBulkRequestBytes,
  maxCsvBytes,
  parseMembersCsv,
} from "@/app/database/_components/import/csv";

describe("CSV import", () => {
  it("handles BOM, CRLF, quoted commas, escaped quotes and multiline fields", () => {
    const rows = parseMembersCsv(
      '\uFEFFemail,first_name,last_name,profile\r\na@b.com,"A, B",C,"Hello ""friend""\nworld"\r\n',
    );

    expect(rows[0]?.member).toMatchObject({
      email: "a@b.com",
      first_name: "A, B",
      profile: 'Hello "friend"\nworld',
    });
  });

  it.each([
    "email,first_name,last_name\na@b.com,A",
    'email,first_name,last_name\na@b.com,"A,B',
    "email,first_name,last_name\ninvalid,A,B",
    "email,first_name,last_name,discord_id\na@b.com,A,B,123",
    "email,first_name,last_name,role\na@b.com,A,B,admin",
    "email,first_name,last_name,roles\na@b.com,A,B,donor;admin",
    "email,first_name,last_name,role,roles\na@b.com,A,B,donor,mentor",
    "email,email,first_name,last_name\na@b.com,a@b.com,A,B",
  ])("rejects invalid CSV: %s", (csv) => {
    expect(() => parseMembersCsv(csv)).toThrow();
  });

  it.each(["role", "roles"])(
    "reads several roles from the %s column",
    (column) => {
      const rows = parseMembersCsv(
        `email,first_name,last_name,${column}\na@b.com,A,B,mentor; donor;donor\nc@d.com,C,D,googler;recruitment_lead\ne@f.com,E,F,`,
      );

      expect(rows.map((row) => row.member.roles)).toEqual([
        ["mentor", "donor"],
        ["googler", "recruitment_lead"],
        null,
      ]);
    },
  );

  it("reads the company column and leaves blank values unset", () => {
    const rows = parseMembersCsv(
      "email,first_name,last_name,company\na@b.com,A,B,Acme\nc@d.com,C,D,",
    );

    expect(rows.map((row) => row.member.company)).toEqual(["Acme", null]);
  });

  it("preserves duplicate rows for create operations to report failures", () => {
    expect(
      parseMembersCsv("email,first_name,last_name\na@b.com,A,B\na@b.com,A,B"),
    ).toHaveLength(2);
  });
});

describe("CSV regression cases", () => {
  it.each([
    "2026-02-30T12:00:00Z",
    "2025-02-29T12:00:00Z",
    "2024-04-31T12:00:00Z",
    "2024-13-01T12:00:00Z",
    "2024-01-01T24:00:00Z",
    "2024-01-01T12:00:00",
    "2999-01-01T12:00:00Z",
  ])("rejects invalid or future joined dates: %s", (date) => {
    expect(() =>
      parseMembersCsv(
        `email,first_name,last_name,joined_at\na@b.com,A,B,${date}`,
      ),
    ).toThrow("Row 2: joined_at");
  });

  it("accepts leap days and normalizes timezone offsets", () => {
    const rows = parseMembersCsv(
      "email,first_name,last_name,joined_at\na@b.com,A,B,2024-02-29T12:00:00+05:30",
    );

    expect(rows[0]?.member.joined_at).toBe("2024-02-29T06:30:00.000Z");
  });

  it("preserves spreadsheet row numbers across blanks and multiline cells", () => {
    const rows = parseMembersCsv(
      'email,first_name,last_name,profile\r\n\r\na@b.com,A,B,"line one\r\nline two"\r\n\r\nc@d.com,C,D,',
    );

    expect(rows.map((row) => row.sourceRow)).toEqual([3, 5]);
    expect(rows[0]?.member.profile).toBe("line one\r\nline two");
  });

  it("uses the original spreadsheet row number in validation errors", () => {
    expect(() =>
      parseMembersCsv("email,first_name,last_name\n\ninvalid,A,B"),
    ).toThrow("Row 3: Enter a valid email");
  });

  it("rejects files larger than the advertised limit", () => {
    expect(() => parseMembersCsv("x".repeat(maxCsvBytes + 1))).toThrow(
      "1 MB or less",
    );
  });

  it("rejects a small CSV whose escaped JSON exceeds the HTTP request limit", () => {
    const csv = `email,first_name,last_name,profile\na@b.com,A,B,${"\u0000".repeat(360000)}`;

    expect(new TextEncoder().encode(csv).length).toBeLessThan(maxCsvBytes);
    expect(() => parseMembersCsv(csv)).toThrow(
      "expands beyond the import size limit",
    );
  });

  it("counts the import mode toward the HTTP request limit", () => {
    const member = {
      email: "a@b.com",
      first_name: "A",
      last_name: "B",
      profile: "",
    };
    const emptyRequestBytes = new TextEncoder().encode(
      JSON.stringify({ members: [member], mode: "upsert" }),
    ).length;
    const missing = maxBulkRequestBytes + 1 - emptyRequestBytes;
    const jsonEscapedNulBytes = 6;
    const profile =
      "\u0000".repeat(Math.floor(missing / jsonEscapedNulBytes)) +
      "x".repeat(missing % jsonEscapedNulBytes);

    expect(
      new TextEncoder().encode(
        JSON.stringify({ members: [{ ...member, profile }] }),
      ).length,
    ).toBeLessThanOrEqual(maxBulkRequestBytes);
    expect(() =>
      parseMembersCsv(
        `email,first_name,last_name,profile\na@b.com,A,B,${profile}`,
      ),
    ).toThrow("expands beyond the import size limit");
  });

  it("accepts a large CSV whose request stays inside the HTTP limit", () => {
    const csv = `email,first_name,last_name,profile\na@b.com,A,B,${"x".repeat(maxCsvBytes - 100)}`;
    const rows = parseMembersCsv(csv);

    expect(
      new TextEncoder().encode(
        JSON.stringify({ members: rows.map((row) => row.member) }),
      ).length,
    ).toBeLessThanOrEqual(maxBulkRequestBytes);
  });

  it("parses birth year and gender", () => {
    const header = "email,first_name,last_name,birth_year,gender";

    const [filled, blank] = parseMembersCsv(
      `${header}\na@b.com,A,B,1998,non_binary\nc@d.com,C,D,,`,
    );

    expect(filled?.member).toMatchObject({
      birth_year: 1998,
      gender: "non_binary",
    });
    expect(blank?.member).toMatchObject({ birth_year: null, gender: null });

    expect(() => parseMembersCsv(`${header}\na@b.com,A,B,1800,`)).toThrow(
      "birth_year",
    );

    const nextYear = new Date().getUTCFullYear() + 1;

    expect(() =>
      parseMembersCsv(`${header}\na@b.com,A,B,${nextYear},`),
    ).toThrow("birth_year");
    expect(() => parseMembersCsv(`${header}\na@b.com,A,B,,unknown`)).toThrow(
      "gender must be one of",
    );
  });
});

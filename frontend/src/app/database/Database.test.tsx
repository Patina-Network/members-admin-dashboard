import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ListData, MemberDetails } from "@/lib/api/generated/types.gen";

import { DatabasePage } from "@/app/database/Database.page";
import { listQueryKey } from "@/lib/api/generated/@tanstack/react-query.gen";
import {
  archiveMany,
  bulkImport,
  careerSuggestions,
  companySuggestions,
  create,
  currentSession,
  details,
  industrySuggestions,
  list,
  update,
} from "@/lib/api/generated/sdk.gen";

vi.mock("@/lib/api/generated/sdk.gen", () => ({
  archiveMany: vi.fn(),
  bulkImport: vi.fn(),
  careerSuggestions: vi.fn(),
  companySuggestions: vi.fn(),
  create: vi.fn(),
  currentSession: vi.fn(),
  details: vi.fn(),
  industrySuggestions: vi.fn(),
  update: vi.fn(),
  list: vi.fn(),
}));

const member: MemberDetails = {
  updated_at: "2020-01-01T00:00:00Z",
  member_id: 1,
  email: "person@example.com",
  first_name: "First",
  last_name: "Last",
  joined_at: null,
  discord_id: null,
  discord_username: null,
  roles: null,
  linkedin_username: null,
  career: null,
};

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <button onClick={() => void navigate(-1)}>History back</button>
      <button onClick={() => void navigate(1)}>History forward</button>
      <output aria-label="Current URL">
        {location.pathname}
        {location.search}
      </output>
    </>
  );
}

const response = new Response(null, { status: 200 });

function renderPage(
  mutationRetry: boolean | number = false,
  initialEntry = "/database",
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: mutationRetry },
    },
  });

  render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <LocationProbe />
          <DatabasePage />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );

  return queryClient;
}

async function openForm() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Add" }));
  await screen.findByRole("textbox", { name: /^Email/ });

  return user;
}

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    screen.getByRole("textbox", { name: /^Email/ }),
    "person@example.com",
  );
  await user.type(screen.getByLabelText(/^First Name/), "First");
  await user.type(screen.getByLabelText(/^Last Name/), "Last");
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error("Promise not initialized");
  };
  let reject: (reason: unknown) => void = () => {
    throw new Error("Promise not initialized");
  };

  const promise = new Promise<T>((complete, fail) => {
    resolve = complete;
    reject = fail;
  });

  return { promise, resolve, reject };
}

function submitForm() {
  const form = screen.getByRole("dialog").querySelector("form");
  if (!form) throw new Error("Member form is missing");
  fireEvent.submit(form);
}

const savedMember = () => ({
  data: member,
  request: new Request("http://localhost/api/members"),
  response,
});

type MemberListResult = {
  data: {
    members: MemberDetails[];
    total: number;
    matching_total: number;
    pages: number;
    hasNextPage: boolean;
    page: number;
    page_size: number;
  };
  request: Request;
  response: Response;
};

const memberList = (
  members: MemberDetails[],
  page = 1,
  total = members.length,
  matchingTotal = total,
): MemberListResult => ({
  data: {
    members,
    total,
    matching_total: matchingTotal,
    pages: Math.ceil(matchingTotal / 10),
    hasNextPage: page < Math.ceil(matchingTotal / 10),
    page,
    page_size: 10,
  },
  request: new Request("http://localhost/api/members"),
  response,
});

function matchesDemographics(
  row: MemberDetails,
  query: NonNullable<ListData["query"]> = {},
) {
  const genders = query.genders?.split(",") ?? [];
  const careers = query.careers?.map((career) => career.toLowerCase()) ?? [];
  const { min_birth_year: min, max_birth_year: max } = query;

  return (
    (genders.length === 0 || genders.includes(row.gender ?? "")) &&
    (careers.length === 0 ||
      careers.includes(row.career?.toLowerCase() ?? "")) &&
    (min === undefined || (row.birth_year ?? -Infinity) >= min) &&
    (max === undefined || (row.birth_year ?? Infinity) <= max)
  );
}

function mockMemberPages(members: MemberDetails[], total = members.length) {
  vi.mocked(list).mockImplementation(async (options) => {
    const query = options?.query;
    const page = query?.page ?? 1;
    const roles = query?.roles?.split(",").filter(Boolean) ?? [];
    const prefix = query?.query?.toLowerCase() ?? "";
    const matches = members.filter(
      (row) =>
        (roles.length === 0 ||
          row.roles?.some((role) => roles.includes(role)) === true) &&
        (query?.googler !== true || row.company?.toLowerCase() === "google") &&
        matchesDemographics(row, query) &&
        (!prefix ||
          [row.first_name, row.last_name, row.email].some((value) =>
            value.toLowerCase().startsWith(prefix),
          )),
    );
    return memberList(
      matches.slice((page - 1) * 10, page * 10),
      page,
      total,
      matches.length,
    );
  });
}

beforeEach(() => {
  vi.mocked(details).mockResolvedValue({
    ...savedMember(),
    data: {
      ...member,
      linkedin_username: "alex",
      instagram_username: null,
      career: "Engineer",
      company: "Acme",
      industry: "Technology",
      school: "Example University",
      grad_date: "Spring 2028",
      preferred_communications: ["email", "discord"],
      profile: "Existing notes",
      roles: ["mentor"],
    },
  });
  vi.mocked(currentSession).mockResolvedValue({
    data: {
      user: { id: "admin", name: "Admin", isAdmin: true },
      csrfToken: "test-csrf",
    },
    request: new Request("http://localhost/api/auth/session"),
    response,
  });
  vi.mocked(list).mockResolvedValue({
    data: {
      members: [],
      total: 0,
      matching_total: 0,
      pages: 0,
      hasNextPage: false,
      page: 1,
      page_size: 10,
    },
    request: new Request("http://localhost/api/members"),
    response,
  });
  vi.mocked(careerSuggestions).mockResolvedValue({
    data: { suggestions: [] },
    request: new Request("http://localhost/api/suggestions/careers"),
    response,
  });
  vi.mocked(companySuggestions).mockResolvedValue({
    data: { suggestions: [] },
    request: new Request("http://localhost/api/suggestions/companies"),
    response,
  });
  vi.mocked(industrySuggestions).mockResolvedValue({
    data: { suggestions: [] },
    request: new Request("http://localhost/api/suggestions/industries"),
    response,
  });
});

describe("add member", () => {
  it("opens the form, validates, submits, and refreshes the table and count", async () => {
    vi.mocked(create).mockResolvedValue({
      data: member,
      request: new Request("http://localhost/api/members"),
      response,
    });

    renderPage();
    const user = await openForm();

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    );

    expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    await fillForm(user);
    vi.mocked(list).mockResolvedValue({
      data: {
        members: [member],
        total: 1,
        matching_total: 1,
        pages: 1,
        hasNextPage: false,
        page: 1,
        page_size: 10,
      },
      request: new Request("http://localhost/api/members"),
      response,
    });

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    );

    expect(await screen.findByText("1 member")).toBeInTheDocument();
    expect(screen.getByText(member.email)).toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      headers: { "X-CSRF-Token": "test-csrf" },
      body: {
        email: member.email,
        first_name: "First",
        last_name: "Last",
        joined_at: null,
        discord_id: null,
        discord_username: null,
        linkedin_username: null,
        instagram_username: null,
        career: null,
        company: null,
        industry: null,
        school: null,
        grad_date: null,
        preferred_communications: null,
        profile: null,
        roles: null,
        secondary_emails: [],
        birth_year: null,
        gender: null,
      },
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("textbox", { name: /^Email/ })).toHaveValue(
      "",
    );
    expect(screen.getByText("Upload Bulk Member(s)")).toBeInTheDocument();
  });

  it("submits all optional member fields with trimmed values", async () => {
    vi.mocked(create).mockResolvedValue(savedMember());

    renderPage();
    const user = await openForm();
    await fillForm(user);

    const details = screen.getByRole("button", {
      name: /Social & Professional/,
    });
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("group", { name: "Roles" })).toBeVisible();

    await user.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");

    await user.click(screen.getByRole("checkbox", { name: "Mentor" }));
    await user.click(screen.getByRole("checkbox", { name: "Donor" }));
    await user.type(screen.getByLabelText("Discord ID"), "123");

    await user.click(details);
    expect(details).toHaveAttribute("aria-expanded", "false");
    await user.click(details);
    expect(screen.getByLabelText("Discord ID")).toHaveValue("123");

    await user.clear(screen.getByLabelText("Discord ID"));

    for (const [name, value] of [
      ["LinkedIn Username", " alex-rivera "],
      ["Instagram Username", " alex.rivera "],
      ["Career", " Engineer "],
      ["Company", " Acme "],
      ["Industry", " Technology "],
      ["School", " Example University "],
      ["Grad Date", " Spring 2028 "],
      ["Birth Year", "2006"],
      ["Profile notes", " Private notes "],
    ] as const) {
      fireEvent.change(screen.getByRole("textbox", { name }), {
        target: { value },
      });
    }

    await user.click(screen.getByRole("textbox", { name: "Gender" }));
    await user.click(await screen.findByRole("option", { name: "Female" }));
    await user.click(screen.getByRole("checkbox", { name: "Discord" }));
    await user.click(screen.getByRole("checkbox", { name: "LinkedIn" }));

    submitForm();
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        headers: { "X-CSRF-Token": "test-csrf" },
        body: expect.objectContaining({
          linkedin_username: "alex-rivera",
          instagram_username: "alex.rivera",
          career: "Engineer",
          company: "Acme",
          industry: "Technology",
          school: "Example University",
          grad_date: "Spring 2028",
          preferred_communications: ["discord", "linked_in"],
          profile: "Private notes",
          roles: ["mentor", "donor"],
          birth_year: 2006,
          gender: "female",
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Add" }));
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(screen.getByLabelText("LinkedIn Username")).toHaveValue("");
    expect(screen.getByLabelText("Profile notes")).toHaveValue("");
  });

  it("suggests careers, companies and industries from the server, keeps a failed lookup usable as free text, and submits the pick", async () => {
    vi.mocked(create).mockResolvedValue(savedMember());
    vi.mocked(careerSuggestions).mockImplementation(async (options) => ({
      data: {
        suggestions:
          options?.query?.query === "eng" ?
            ["Engineering Manager", "Software Engineer"]
          : [],
      },
      request: new Request("http://localhost/api/suggestions/careers"),
      response,
    }));
    vi.mocked(companySuggestions).mockImplementation(async (options) => ({
      data: {
        suggestions: options?.query?.query === "ac" ? ["Acme"] : [],
      },
      request: new Request("http://localhost/api/suggestions/companies"),
      response,
    }));
    vi.mocked(industrySuggestions).mockResolvedValue({
      data: undefined,
      error: { error: "service unavailable" },
      request: new Request("http://localhost/api/suggestions/industries"),
      response: new Response(null, { status: 503 }),
    });

    renderPage();
    const user = await openForm();
    await fillForm(user);
    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );

    await user.type(
      await screen.findByRole("textbox", { name: "Career" }),
      "eng",
    );
    await user.click(
      await screen.findByRole("option", { name: "Software Engineer" }),
    );
    expect(screen.getByRole("textbox", { name: "Career" })).toHaveValue(
      "Software Engineer",
    );

    await user.type(screen.getByRole("textbox", { name: "Company" }), "ac");
    await user.click(await screen.findByRole("option", { name: "Acme" }));

    await user.type(
      screen.getByRole("textbox", { name: "Industry" }),
      "Biotech",
    );
    await waitFor(() => expect(industrySuggestions).toHaveBeenCalled());
    expect(
      screen
        .queryAllByRole("listbox")
        .flatMap((listbox) => within(listbox).queryAllByRole("option")),
    ).toEqual([]);

    submitForm();
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        headers: { "X-CSRF-Token": "test-csrf" },
        body: expect.objectContaining({
          career: "Software Engineer",
          company: "Acme",
          industry: "Biotech",
        }),
      }),
    );
  });

  it.each([
    "https://linkedin.com/in/alex",
    "@alex",
    "alex rivera",
    "alex?x",
    "alex#bio",
  ])("rejects invalid social usernames: %s", async (username) => {
    renderPage();
    const user = await openForm();
    await fillForm(user);

    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );
    await user.type(screen.getByLabelText("LinkedIn Username"), username);
    await user.type(screen.getByLabelText("Instagram Username"), username);

    const details = screen.getByRole("button", {
      name: /Social & Professional/,
    });
    await user.click(details);
    expect(details).toHaveAttribute("aria-expanded", "false");

    submitForm();
    expect(details).toHaveAttribute("aria-expanded", "true");

    expect(
      await screen.findAllByText(
        "Please enter a username without a URL, @, or spaces",
      ),
    ).toHaveLength(2);
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByLabelText("LinkedIn Username")).toHaveValue(username);
  });

  it("shows a list error while keeping the add form available", async () => {
    vi.mocked(list).mockRejectedValue(new Error("Service unavailable"));

    renderPage();
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load members",
    );

    await openForm();
    expect(screen.getByRole("textbox", { name: /^Email/ })).toBeInTheDocument();
  });

  it("validates Discord fields together and rejects future joined dates", async () => {
    renderPage();
    const user = await openForm();
    await fillForm(user);

    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );
    await user.type(screen.getByLabelText("Discord ID"), "123");

    const future = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
    fireEvent.change(screen.getByLabelText("Joined At"), {
      target: { value: future },
    });

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    );

    expect(
      await screen.findByText("Discord username is required with an ID"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Joined at must not be in the future"),
    ).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("does not create a member when the session check fails", async () => {
    vi.mocked(currentSession).mockResolvedValueOnce({
      data: undefined,
      error: { error: "service unavailable" },
      request: new Request("http://localhost/api/auth/session"),
      response: new Response(null, { status: 503 }),
    });

    renderPage();
    const user = await openForm();
    await fillForm(user);
    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to check your session. Please try again.",
    );
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the form open and preserves values on duplicate email", async () => {
    vi.mocked(create).mockResolvedValue({
      data: undefined,
      error: { error: "already exists" },
      request: new Request("http://localhost/api/members"),
      response: new Response(null, { status: 409 }),
    });

    renderPage();
    const user = await openForm();
    await fillForm(user);

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A member with this email or social account already exists.",
    );
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveValue(
      member.email,
    );
  });

  it("blocks same-tick submissions and dismissal until the write finishes", async () => {
    const pending = deferred<ReturnType<typeof savedMember>>();
    vi.mocked(create).mockReturnValue(pending.promise);

    renderPage();
    const user = await openForm();
    await fillForm(user);

    submitForm();
    submitForm();

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    vi.mocked(list).mockResolvedValue(memberList([member]));
    await act(async () => pending.resolve(savedMember()));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("textbox", { name: /^Email/ })).toBeInTheDocument();
  });

  it("does not automatically retry an uncertain write", async () => {
    vi.mocked(create).mockResolvedValue({
      data: undefined,
      error: { error: "upstream timeout" },
      request: new Request("http://localhost/api/members"),
      response: new Response(null, { status: 504 }),
    });

    renderPage(3);
    const user = await openForm();
    await fillForm(user);

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not confirm whether the member was added",
    );
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveValue(
      member.email,
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }),
    ).toBeEnabled();

    vi.mocked(create).mockResolvedValue(savedMember());
    vi.mocked(list).mockResolvedValue(memberList([member]));

    submitForm();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe("edit member", () => {
  it.each([
    { discord_id: "123", discord_username: null },
    { discord_id: null, discord_username: "existing" },
  ])(
    "allows name edits with untouched incomplete Discord data: %j",
    async (discord) => {
      vi.mocked(list).mockResolvedValue(memberList([member]));
      vi.mocked(details).mockResolvedValueOnce({
        ...savedMember(),
        data: {
          ...member,
          ...discord,
          linkedin_username: null,
          instagram_username: null,
          career: null,
          industry: null,
          profile: null,
          roles: ["mentor"],
        },
      });
      vi.mocked(update).mockResolvedValue(savedMember());

      renderPage();
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", { name: "Edit member 1" }),
      );
      await user.clear(await screen.findByLabelText(/^First Name/));
      await user.type(screen.getByLabelText(/^First Name/), "Changed");

      submitForm();
      await waitFor(() =>
        expect(update).toHaveBeenCalledWith({
          headers: { "X-CSRF-Token": "test-csrf" },
          path: { member_id: 1 },
          body: {
            expected_updated_at: member.updated_at,
            first_name: "Changed",
          },
        }),
      );
    },
  );

  it("keeps a stale form open with conflict feedback", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(update).mockResolvedValueOnce({
      data: undefined,
      error: {
        error: "member changed since it was opened; reopen it before saving",
      },
      request: new Request("http://localhost/api/members/1"),
      response: new Response(null, { status: 409 }),
    });

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await user.clear(await screen.findByLabelText(/^First Name/));
    await user.type(screen.getByLabelText(/^First Name/), "Keep this");

    submitForm();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Another admin changed this member",
    );
    expect(screen.getByLabelText(/^First Name/)).toHaveValue("Keep this");
    expect(update).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, "Your session expired"],
    [403, "You do not have permission"],
    [404, "This member could not be found"],
  ])("explains member detail errors for HTTP %s", async (status, message) => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(details).mockResolvedValueOnce({
      data: undefined,
      error: { error: "not found" },
      request: new Request("http://localhost/api/members/1"),
      response: new Response(null, { status }),
    });

    renderPage();
    await userEvent.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(
      screen.queryByRole("button", { name: "Save changes" }),
    ).not.toBeInTheDocument();
  });

  it("omits the joined timestamp when editing other fields", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    const original = "2020-01-02T03:04:05.123456Z";
    vi.mocked(details).mockResolvedValueOnce({
      ...savedMember(),
      data: {
        ...member,
        joined_at: original,
        linkedin_username: null,
        instagram_username: null,
        career: null,
        industry: null,
        profile: null,
        roles: null,
      },
    });

    vi.mocked(update).mockResolvedValue(savedMember());

    renderPage();
    await userEvent.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    submitForm();
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { expected_updated_at: member.updated_at },
        }),
      ),
    );
  });

  it("keeps editing unavailable until full details load and allows retry", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(details).mockRejectedValueOnce(new Error("Offline"));

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load member details",
    );
    expect(
      screen.queryByRole("button", { name: "Save changes" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Profile notes")).toHaveValue(
      "Existing notes",
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("saves cleared optional fields", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(update).mockResolvedValue(savedMember());

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );
    await user.clear(screen.getByLabelText("LinkedIn Username"));
    await user.clear(await screen.findByRole("textbox", { name: "Career" }));
    await user.clear(screen.getByRole("textbox", { name: "Company" }));
    await user.clear(screen.getByLabelText("Profile notes"));
    await user.click(screen.getByRole("checkbox", { name: "Mentor" }));

    submitForm();
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            linkedin_username: null,
            career: null,
            company: null,
            profile: null,
            roles: null,
          }),
        }),
      ),
    );
  });

  it("prefills, validates, saves, and refreshes the row", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    const changed = { ...member, first_name: "Updated" };
    vi.mocked(update).mockResolvedValue({ ...savedMember(), data: changed });

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );

    await screen.findByRole("textbox", { name: /^Email/ });
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveValue(
      member.email,
    );
    expect(screen.getByLabelText(/^First Name/)).toHaveValue("First");
    expect(screen.getByLabelText("Joined At")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Profile notes")).toHaveValue(
      "Existing notes",
    );

    await user.clear(screen.getByLabelText(/^First Name/));
    submitForm();

    expect(
      await screen.findByText("First name is required"),
    ).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/^First Name/), "Updated");
    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );
    expect(screen.getByLabelText("LinkedIn Username")).toHaveValue("alex");
    await user.clear(await screen.findByRole("textbox", { name: "Career" }));
    await user.type(
      screen.getByRole("textbox", { name: "Career" }),
      "Designer",
    );
    expect(screen.getByRole("textbox", { name: "Company" })).toHaveValue(
      "Acme",
    );
    await user.clear(screen.getByRole("textbox", { name: "Company" }));
    await user.type(screen.getByRole("textbox", { name: "Company" }), "Globex");
    expect(screen.getByLabelText("School")).toHaveValue("Example University");
    await user.clear(screen.getByLabelText("School"));
    await user.type(screen.getByLabelText("School"), "Other University");
    await user.clear(screen.getByLabelText("Grad Date"));
    expect(screen.getByRole("checkbox", { name: "Discord" })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Email" }));
    await user.click(screen.getByRole("checkbox", { name: "Phone Number" }));
    await user.clear(screen.getByLabelText("Profile notes"));
    await user.type(screen.getByLabelText("Profile notes"), "Updated notes");
    expect(screen.getByRole("checkbox", { name: "Mentor" })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Volunteer" }));

    vi.mocked(list).mockResolvedValue(memberList([changed]));
    submitForm();

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        headers: { "X-CSRF-Token": "test-csrf" },
        path: { member_id: 1 },
        body: {
          expected_updated_at: member.updated_at,
          first_name: "Updated",
          career: "Designer",
          company: "Globex",
          school: "Other University",
          grad_date: null,
          preferred_communications: ["discord", "phone_number"],
          profile: "Updated notes",
          roles: ["mentor", "volunteer"],
        },
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Updated")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("clears stale paired Discord errors when either value changes", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    await user.click(
      screen.getByRole("button", { name: /Social & Professional/ }),
    );
    await user.type(screen.getByLabelText("Discord ID"), "123");

    submitForm();
    expect(
      await screen.findByText("Discord username is required with an ID"),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Discord ID"));
    expect(
      screen.queryByText("Discord username is required with an ID"),
    ).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Discord Username"), "testuser");
    submitForm();
    expect(
      await screen.findByText("Discord ID is required with a username"),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Discord Username"));
    expect(
      screen.queryByText("Discord ID is required with a username"),
    ).not.toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it("shows a refresh error with the last confirmed server page after an edit", async () => {
    vi.mocked(list)
      .mockResolvedValueOnce(memberList([member]))
      .mockRejectedValue(new Error("offline"));
    vi.mocked(update).mockResolvedValue({
      ...savedMember(),
      data: { ...member, first_name: "Saved" },
    });

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    await user.clear(screen.getByLabelText(/^First Name/));
    await user.type(screen.getByLabelText(/^First Name/), "Saved");

    submitForm();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    expect(
      await screen.findByText("Unable to refresh members"),
    ).toBeInTheDocument();
    expect(screen.getByText(member.first_name)).toBeInTheDocument();
  });

  it("does not retry uncertain updates and retains entered values", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(update).mockResolvedValue({
      data: undefined,
      error: { error: "upstream timeout" },
      request: new Request("http://localhost/api/members/1"),
      response: new Response(null, { status: 504 }),
    });

    renderPage(3);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    await user.clear(screen.getByLabelText(/^First Name/));
    await user.type(screen.getByLabelText(/^First Name/), "Keep this");

    submitForm();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not confirm whether the member was updated",
    );
    expect(screen.getByLabelText(/^First Name/)).toHaveValue("Keep this");
    expect(update).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("preserves values on errors and blocks duplicate pending saves", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    const pending = deferred<{
      data: undefined;
      error: { error: string };
      request: Request;
      response: Response;
    }>();
    vi.mocked(update).mockReturnValue(pending.promise);

    renderPage(3);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Edit member 1" }),
    );
    await screen.findByRole("textbox", { name: /^Email/ });

    submitForm();
    submitForm();

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () =>
      pending.resolve({
        data: undefined,
        request: new Request("http://localhost/api/members/1"),
        response: new Response(null, { status: 409 }),
        error: { error: "already exists" },
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already exists",
    );
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveValue(
      member.email,
    );
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe("member list states", () => {
  it("distinguishes loading from an empty result", async () => {
    const pending = deferred<MemberListResult>();
    vi.mocked(list).mockReturnValueOnce(pending.promise);

    renderPage();
    expect(screen.getByText("Loading members…")).toBeInTheDocument();
    expect(
      screen.queryByText("Members will appear here"),
    ).not.toBeInTheDocument();

    await act(async () => pending.resolve(memberList([])));
    expect(await screen.findByText("0 members")).toBeInTheDocument();
    expect(screen.getByText("Members will appear here")).toBeInTheDocument();
  });

  it("shows failed refreshes with cached rows and allows retry", async () => {
    vi.mocked(list).mockResolvedValueOnce(memberList([member]));
    const client = renderPage();

    expect(await screen.findByText(member.email)).toBeInTheDocument();

    vi.mocked(list).mockRejectedValueOnce(new Error("Offline"));
    await act(async () => {
      await client.invalidateQueries();
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to refresh members",
    );
    expect(screen.getByText(member.email)).toBeInTheDocument();

    vi.mocked(list).mockResolvedValueOnce(memberList([]));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("0 members")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows discord and role in the row and the rest under see more", async () => {
    vi.mocked(list).mockResolvedValue(
      memberList([
        {
          ...member,
          discord_username: "deltaherb",
          discord_id: "999",
          joined_at: "2026-10-28T21:00:00Z",
          roles: ["mentor", "donor"],
          linkedin_username: "angela",
          career: "Engineer",
          company: "Acme",
          school: "Example University",
          grad_date: "Spring 2028",
          preferred_communications: ["email", "linked_in"],
        },
      ]),
    );

    renderPage();
    expect(await screen.findByText("deltaherb")).toBeInTheDocument();
    expect(screen.getByText("Mentor, Donor")).toBeInTheDocument();
    expect(screen.queryByText("Joined at:")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Show additional info for member 1" }),
    );

    expect(screen.getByText("Joined at:")).toBeInTheDocument();
    expect(screen.getByText("999")).toBeInTheDocument();
    expect(screen.getByText("angela")).toBeInTheDocument();
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText("Example University")).toBeInTheDocument();
    expect(screen.getByText("Spring 2028")).toBeInTheDocument();
    expect(screen.getByText("Email, LinkedIn")).toBeInTheDocument();
    expect(await screen.findByText("Existing notes")).toBeInTheDocument();
    expect(details).toHaveBeenCalledWith(
      expect.objectContaining({ path: { member_id: 1 } }),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Hide additional info for member 1" }),
    );
    expect(screen.queryByText("Joined at:")).not.toBeInTheDocument();
  });

  it("keeps the selected page after remounting with the saved URL", async () => {
    const members = Array.from({ length: 21 }, (_, index) => ({
      ...member,
      member_id: index + 1,
      email: `person${index + 1}@example.com`,
    }));
    mockMemberPages(members);

    renderPage(false, "/database?filter=active");
    await screen.findByText("person1@example.com");

    await userEvent.click(screen.getByRole("button", { name: "2" }));
    const savedUrl = screen.getByLabelText("Current URL").textContent;
    expect(savedUrl).toBe("/database?filter=active&page=2");

    cleanup();

    const pending = deferred<MemberListResult>();
    vi.mocked(list).mockReturnValueOnce(pending.promise);
    renderPage(false, savedUrl);

    expect(screen.getByText("Loading members…")).toHaveAttribute(
      "role",
      "status",
    );
    expect(screen.getByLabelText("Current URL")).toHaveTextContent("page=2");
    expect(
      screen.queryByText("Members will appear here"),
    ).not.toBeInTheDocument();

    await act(async () =>
      pending.resolve(memberList(members.slice(10, 20), 2, members.length)),
    );
    expect(await screen.findByText("person11@example.com")).toBeInTheDocument();
    expect(screen.queryByText("person1@example.com")).not.toBeInTheDocument();
    expect(screen.queryByText("Loading members…")).not.toBeInTheDocument();
  });

  it.each(["bad", "-1", "1.5", "999"])(
    "corrects an invalid saved page %s after loading",
    async (page) => {
      vi.mocked(list).mockResolvedValue(memberList([member]));

      renderPage(false, `/database?page=${page}&filter=active`);
      await waitFor(() =>
        expect(screen.getByText(member.email)).toBeInTheDocument(),
      );

      await waitFor(() =>
        expect(screen.getByLabelText("Current URL")).toHaveTextContent(
          "/database?page=1&filter=active",
        ),
      );
    },
  );

  it("searches all pages by name and resets pagination when the search changes", async () => {
    const members = Array.from({ length: 21 }, (_, index) => ({
      ...member,
      member_id: index + 1,
      email: `person${index + 1}@example.com`,
      first_name: index === 0 ? "Angela" : "Nancy",
      last_name: index === 0 ? "Yu" : "Huang",
    }));
    mockMemberPages(members);

    renderPage(false, "/database?page=3");
    await screen.findByText("person21@example.com");
    expect(list).toHaveBeenCalledWith({
      query: { query: "", page: 3, page_size: 10, roles: "" },
      signal: expect.any(AbortSignal),
    });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search members"), "ANG");

    await waitFor(() => {
      expect(list).toHaveBeenCalledWith({
        query: { query: "ANG", page: 1, page_size: 10, roles: "" },
        signal: expect.any(AbortSignal),
      });
      expect(screen.getByText("person1@example.com")).toBeInTheDocument();
      expect(
        screen.queryByText("person21@example.com"),
      ).not.toBeInTheDocument();
      expect(screen.getByText("1 matching member")).toBeInTheDocument();
      expect(screen.getByText("21 members")).toBeInTheDocument();
      expect(screen.getByLabelText("Current URL")).toHaveTextContent("page=1");
    });

    await user.clear(screen.getByLabelText("Search members"));
    await user.type(screen.getByLabelText("Search members"), "Nobody");
    expect(
      await screen.findByText("No members match your search"),
    ).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith({
      query: { query: "Nobody", page: 1, page_size: 10, roles: "" },
      signal: expect.any(AbortSignal),
    });

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText("Search members")).toHaveValue("");
    expect(await screen.findByText("person1@example.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Current URL")).not.toHaveTextContent(
      "search=",
    );
  });

  it("restores the search and its second page from the URL", async () => {
    const members = Array.from({ length: 12 }, (_, index) => ({
      ...member,
      member_id: index + 1,
      email: `person${index + 1}@example.com`,
      first_name: "Nancy",
      last_name: "Huang",
    }));
    mockMemberPages(members);

    renderPage(false, "/database?search=NAN&page=2");

    expect(screen.getByLabelText("Search members")).toHaveValue("NAN");
    expect(await screen.findByText("person11@example.com")).toBeInTheDocument();
    expect(screen.queryByText("person1@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("12 matching members")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith({
      query: { query: "NAN", page: 2, page_size: 10, roles: "" },
      signal: expect.any(AbortSignal),
    });
  });

  it("clamps an out-of-range server page and corrects the URL", async () => {
    vi.mocked(list).mockResolvedValue({
      ...memberList([member]),
      data: { ...memberList([member]).data, page: 9, pages: 2 },
    });
    renderPage(false, "/database?page=9");
    await waitFor(() =>
      expect(screen.getByLabelText("Current URL")).toHaveTextContent("page=2"),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "2" })).toHaveAttribute(
        "data-active",
        "true",
      ),
    );
    expect(screen.queryByRole("button", { name: "9" })).not.toBeInTheDocument();
  });

  it("pages the table and keeps the header on the full count", async () => {
    const members = Array.from({ length: 40 }, (_, index) => ({
      ...member,
      member_id: index + 1,
      email: `person${index + 1}@example.com`,
    }));
    mockMemberPages(members);

    renderPage();
    expect(await screen.findByText("40 members")).toBeInTheDocument();
    expect(screen.getByText("person1@example.com")).toBeInTheDocument();
    expect(screen.queryByText("person11@example.com")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "2" }));
    expect(await screen.findByText("person11@example.com")).toBeInTheDocument();
    expect(screen.queryByText("person1@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("40 members")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "4" }));
    expect(await screen.findByText("person31@example.com")).toBeInTheDocument();
    expect(screen.getByText("person40@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "5" })).not.toBeInTheDocument();
  });

  it("waits for the complete list instead of inventing a total after creation", async () => {
    const pending = deferred<MemberListResult>();
    const refresh = deferred<MemberListResult>();
    vi.mocked(list)
      .mockReturnValueOnce(pending.promise)
      .mockReturnValueOnce(refresh.promise);
    vi.mocked(create).mockResolvedValue(savedMember());

    renderPage();
    const user = await openForm();
    await fillForm(user);

    submitForm();

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("1 member")).not.toBeInTheDocument();
    expect(screen.getByRole("table").querySelector("tbody")).toHaveAttribute(
      "aria-busy",
      "true",
    );

    await act(async () => pending.resolve(memberList([])));
    expect(screen.queryByText("1 member")).not.toBeInTheDocument();

    await act(async () => refresh.resolve(memberList([member])));
    expect(await screen.findByText(member.email)).toBeInTheDocument();
  });

  it("refetches after creation while the initial request is pending", async () => {
    const pending = deferred<MemberListResult>();
    vi.mocked(list)
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(memberList([member]));
    vi.mocked(create).mockResolvedValue(savedMember());

    renderPage();
    const signal = vi.mocked(list).mock.calls[0]?.[0]?.signal;

    const user = await openForm();
    await fillForm(user);

    submitForm();

    expect(await screen.findByText("1 member")).toBeInTheDocument();
    expect(signal?.aborted).toBe(true);

    await act(async () => pending.resolve(memberList([])));
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.getByText(member.email)).toBeInTheDocument();
  });
});

describe("archive members", () => {
  const members = Array.from({ length: 12 }, (_, index) => ({
    ...member,
    member_id: index + 1,
    email: `person${index + 1}@example.com`,
    first_name: `First${index + 1}`,
  }));

  const archiveResult = (
    archived: number[],
    failed: { member_id: number; error: string }[] = [],
  ) => ({
    data: { archived, failed },
    request: new Request("http://localhost/api/members/archive"),
    response,
  });

  it("archives one member from its row button after confirmation", async () => {
    vi.mocked(list).mockResolvedValue(memberList([member]));
    vi.mocked(archiveMany).mockResolvedValue(archiveResult([1]));

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Archive member 1" }),
    );

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("1 member")).toBeInTheDocument();
    expect(dialog.getByText(member.email)).toBeInTheDocument();
    expect(archiveMany).not.toHaveBeenCalled();

    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Archive member 1" }));
    vi.mocked(list).mockResolvedValue(memberList([]));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(archiveMany).toHaveBeenCalledWith({
      body: { member_ids: [1] },
      headers: { "X-CSRF-Token": "test-csrf" },
    });
    expect(screen.getByText("0 members")).toBeInTheDocument();
    expect(screen.queryByText(member.email)).not.toBeInTheDocument();
    expect(screen.queryByText(/selected$/)).not.toBeInTheDocument();
  });

  it("keeps the selection across pages and archives it after confirmation", async () => {
    mockMemberPages(members);
    vi.mocked(archiveMany).mockResolvedValue(archiveResult([2, 11, 12]));

    renderPage();
    const user = userEvent.setup();
    await screen.findByText("person1@example.com");

    expect(
      screen.queryByRole("button", { name: "Archive selected" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select member 2" }));
    expect(screen.getByText("1 member selected")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select all members on this page" }),
    ).toBePartiallyChecked();

    await user.click(screen.getByRole("button", { name: "2" }));
    await user.click(
      screen.getByRole("checkbox", { name: "Select all members on this page" }),
    );
    expect(
      screen.getByText("3 members selected (1 not on this page)"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select member 11" }),
    ).toBeChecked();

    await user.click(screen.getByRole("button", { name: "1" }));
    expect(
      screen.getByRole("checkbox", { name: "Select member 2" }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Select member 1" }),
    ).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Archive selected" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(
      dialog
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[2]?.textContent),
    ).toEqual([
      "person2@example.com",
      "person11@example.com",
      "person12@example.com",
    ]);
    expect(archiveMany).not.toHaveBeenCalled();

    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByText("3 members selected (2 not on this page)"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archive selected" }));
    mockMemberPages(
      members.filter(({ member_id }) => ![2, 11, 12].includes(member_id)),
    );
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(archiveMany).toHaveBeenCalledWith({
      body: { member_ids: [2, 11, 12] },
      headers: { "X-CSRF-Token": "test-csrf" },
    });
    expect(screen.getByText("9 members")).toBeInTheDocument();
    expect(screen.queryByText("person2@example.com")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Archive selected" }),
    ).not.toBeInTheDocument();
  });

  it("counts selected members that are not on the current page", async () => {
    mockMemberPages(members);

    renderPage();
    const user = userEvent.setup();
    await screen.findByText("person1@example.com");

    await user.click(screen.getByRole("checkbox", { name: "Select member 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select member 2" }));
    expect(screen.getByText("2 members selected")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search members"), "First2");
    expect(
      await screen.findByText("2 members selected (1 not on this page)"),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Search members"));
    expect(await screen.findByText("2 members selected")).toBeInTheDocument();
  });

  it("deselects rows, a whole page, and everything", async () => {
    mockMemberPages(members);

    renderPage();
    const user = userEvent.setup();
    await screen.findByText("person1@example.com");

    const pageBox = screen.getByRole("checkbox", {
      name: "Select all members on this page",
    });
    await user.click(pageBox);
    expect(pageBox).toBeChecked();
    expect(screen.getByText("10 members selected")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select member 3" }));
    expect(screen.getByText("9 members selected")).toBeInTheDocument();
    expect(pageBox).toBePartiallyChecked();

    await user.click(pageBox);
    await user.click(pageBox);
    expect(screen.queryByText(/selected$/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select member 1" }));
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(
      screen.getByRole("checkbox", { name: "Select member 1" }),
    ).not.toBeChecked();
    expect(
      screen.queryByRole("button", { name: "Archive selected" }),
    ).not.toBeInTheDocument();
  });

  it("keeps failed members listed and selected after a partial failure", async () => {
    mockMemberPages(members);
    vi.mocked(archiveMany).mockResolvedValue(
      archiveResult([1], [{ member_id: 2, error: "NotFound: gone" }]),
    );

    renderPage();
    const user = userEvent.setup();
    await screen.findByText("person1@example.com");

    await user.click(screen.getByRole("checkbox", { name: "Select member 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select member 2" }));
    await user.click(screen.getByRole("button", { name: "Archive selected" }));

    mockMemberPages(members.slice(1));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "1 member could not be archived.",
    );
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("NotFound: gone")).toBeInTheDocument();
    expect(dialog.getByText("person2@example.com")).toBeInTheDocument();
    expect(dialog.queryByText("person1@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("1 member selected")).toBeInTheDocument();
  });

  it("blocks duplicate writes and keeps the selection when the result is uncertain", async () => {
    mockMemberPages(members);
    const pending = deferred<{
      data: undefined;
      error: { error: string };
      request: Request;
      response: Response;
    }>();
    vi.mocked(archiveMany).mockReturnValue(pending.promise);

    renderPage(3);
    const user = userEvent.setup();
    await screen.findByText("person1@example.com");

    await user.click(screen.getByRole("checkbox", { name: "Select member 1" }));
    await user.click(screen.getByRole("button", { name: "Archive selected" }));

    const confirm = screen.getByRole("button", { name: "Confirm" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    await waitFor(() => expect(archiveMany).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () =>
      pending.resolve({
        data: undefined,
        error: { error: "upstream timeout" },
        request: new Request("http://localhost/api/members/archive"),
        response: new Response(null, { status: 504 }),
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not confirm whether the members were archived",
    );
    expect(archiveMany).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 member selected")).toBeInTheDocument();
  });
});

it("uses the server page count when its effective page size differs", async () => {
  const members = Array.from({ length: 5 }, (_, index) => ({
    ...member,
    member_id: index + 1,
    email: `page${index}@example.com`,
  }));
  vi.mocked(list).mockResolvedValue({
    ...memberList(members),
    data: {
      members,
      total: 6,
      matching_total: 6,
      page: 1,
      page_size: 5,
      pages: 2,
      hasNextPage: true,
    },
  });
  renderPage();
  await screen.findByText("page0@example.com");
  expect(screen.getByRole("button", { name: "2" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "3" })).not.toBeInTheDocument();
});

it("requests server results using the search restored from the URL", async () => {
  const frank = {
    ...member,
    member_id: 2,
    first_name: "Frank",
    last_name: "Lee",
    email: "frank@example.com",
  };
  vi.mocked(list).mockResolvedValue({
    ...memberList([frank]),
    data: {
      members: [frank],
      total: 3,
      matching_total: 1,
      pages: 1,
      hasNextPage: false,
      page: 1,
      page_size: 10,
    },
  });

  renderPage(false, "/database?search=f");

  expect(await screen.findByText("frank@example.com")).toBeInTheDocument();
  expect(list).toHaveBeenCalledWith({
    query: { query: "f", page: 1, page_size: 10, roles: "" },
    signal: expect.any(AbortSignal),
  });
  expect(screen.queryByText("sofia@example.com")).not.toBeInTheDocument();
  expect(screen.queryByText("anna@example.com")).not.toBeInTheDocument();
  expect(screen.getByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("3 members")).toBeInTheDocument();
});

it("filters by role from the button under Add and keeps that filter in the URL", async () => {
  mockMemberPages([
    {
      ...member,
      member_id: 1,
      first_name: "Sofia",
      email: "sofia@example.com",
      roles: ["mentee"],
    },
    {
      ...member,
      member_id: 2,
      first_name: "Frank",
      email: "frank@example.com",
      roles: ["mentor"],
    },
    {
      ...member,
      member_id: 3,
      first_name: "Anna",
      email: "anna@example.com",
      roles: null,
    },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("sofia@example.com");

  await user.click(screen.getByRole("button", { name: "Filters" }));
  await user.click(screen.getByRole("checkbox", { name: "Mentor" }));

  expect(await screen.findByText("frank@example.com")).toBeInTheDocument();
  expect(screen.queryByText("sofia@example.com")).not.toBeInTheDocument();
  expect(screen.queryByText("anna@example.com")).not.toBeInTheDocument();
  expect(screen.getByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("3 members")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("role=mentor");
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("page=1");

  await user.click(screen.getByRole("checkbox", { name: "Mentee" }));
  expect(await screen.findByText("sofia@example.com")).toBeInTheDocument();
  expect(await screen.findByText("frank@example.com")).toBeInTheDocument();
  expect(screen.getByText("2 matching members")).toBeInTheDocument();

  await user.click(screen.getByRole("checkbox", { name: "Mentor" }));
  await user.click(screen.getByRole("checkbox", { name: "Mentee" }));

  expect(await screen.findByText("anna@example.com")).toBeInTheDocument();
  expect(screen.queryByText("1 matching member")).not.toBeInTheDocument();
});

it("filters by donor and volunteer, alone and together", async () => {
  mockMemberPages([
    {
      ...member,
      member_id: 1,
      email: "both@example.com",
      roles: ["mentor", "donor"],
    },
    {
      ...member,
      member_id: 2,
      email: "volunteer@example.com",
      roles: ["volunteer"],
    },
    {
      ...member,
      member_id: 3,
      email: "mentor@example.com",
      roles: ["mentor"],
    },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("mentor@example.com");

  await user.click(screen.getByRole("button", { name: "Filters" }));
  await user.click(screen.getByRole("checkbox", { name: "Donor" }));

  expect(await screen.findByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("both@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("role=donor");

  await user.click(screen.getByRole("checkbox", { name: "Volunteer" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.getByText("both@example.com")).toBeInTheDocument();
  expect(screen.getByText("volunteer@example.com")).toBeInTheDocument();
  expect(screen.queryByText("mentor@example.com")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    "role=donor&role=volunteer",
  );

  await user.click(screen.getByRole("checkbox", { name: "Donor" }));

  expect(await screen.findByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("volunteer@example.com")).toBeInTheDocument();
  expect(screen.queryByText("both@example.com")).not.toBeInTheDocument();
});

it("tags members at Google and filters by Googler and Recruitment Lead", async () => {
  mockMemberPages([
    {
      ...member,
      member_id: 1,
      email: "googler@example.com",
      company: "google",
    },
    {
      ...member,
      member_id: 2,
      email: "both@example.com",
      company: "Google",
      roles: ["recruitment_lead"],
    },
    {
      ...member,
      member_id: 3,
      email: "lead@example.com",
      company: "Google Ventures",
      roles: ["recruitment_lead"],
    },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("lead@example.com");

  expect(screen.getAllByText("Googler")).toHaveLength(2);

  await user.click(screen.getByRole("button", { name: "Filters" }));
  await user.click(screen.getByRole("checkbox", { name: "Googler" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.queryByText("lead@example.com")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    "googler=true",
  );

  await user.click(
    within(screen.getByRole("group", { name: "Roles" })).getByRole("checkbox", {
      name: "Recruitment Lead",
    }),
  );

  expect(await screen.findByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("both@example.com")).toBeInTheDocument();

  await user.click(screen.getByRole("checkbox", { name: "Googler" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.getByText("lead@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).not.toHaveTextContent("googler");
});

it("filters by gender and age group, together and alone", async () => {
  const currentYear = new Date().getUTCFullYear();
  mockMemberPages([
    {
      ...member,
      member_id: 1,
      email: "female20@example.com",
      gender: "female",
      birth_year: currentYear - 20,
    },
    {
      ...member,
      member_id: 2,
      email: "female28@example.com",
      gender: "female",
      birth_year: currentYear - 28,
    },
    {
      ...member,
      member_id: 3,
      email: "male22@example.com",
      gender: "male",
      birth_year: currentYear - 22,
    },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("male22@example.com");

  await user.click(screen.getByRole("button", { name: "Filters" }));
  expect(screen.getByRole("radio", { name: "Any age" })).toBeChecked();

  await user.click(screen.getByRole("radio", { name: "17–22" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.queryByText("female28@example.com")).not.toBeInTheDocument();

  await user.click(screen.getByRole("checkbox", { name: "Female" }));

  expect(await screen.findByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("female20@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    "gender=female&age=17-22",
  );

  await user.click(screen.getByRole("radio", { name: "Any age" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.getByText("female28@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).not.toHaveTextContent("age=17");
});

it.each([
  ["17-22", 22, 17],
  ["23-25", 25, 23],
  ["26-34", 34, 26],
  ["35-44", 44, 35],
  ["45-plus", null, 45],
  ["unknown", null, null],
])(
  "requests the birth years for age=%s",
  async (ageGroup, oldest, youngest) => {
    const currentYear = new Date().getUTCFullYear();
    mockMemberPages([member]);

    renderPage(false, `/database?age=${ageGroup}`);

    await waitFor(() => expect(list).toHaveBeenCalled());
    const query = vi.mocked(list).mock.lastCall?.[0]?.query;
    expect(query?.min_birth_year).toBe(
      oldest === null ? undefined : currentYear - oldest,
    );
    expect(query?.max_birth_year).toBe(
      youngest === null ? undefined : currentYear - youngest,
    );
  },
);

it("clears every filter at once and keeps the search", async () => {
  mockMemberPages([
    { ...member, member_id: 1, email: "first@example.com" },
    { ...member, member_id: 2, email: "second@example.com" },
  ]);

  renderPage(
    false,
    `/database?search=${member.first_name}&role=mentor&googler=true&gender=female&career=Designer&age=26-34`,
  );
  const user = userEvent.setup();
  expect(await screen.findByText("0 matching members")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Filters" }));
  expect(await screen.findByRole("radio", { name: "26–34" })).toBeChecked();
  expect(
    await screen.findByRole("checkbox", { name: "Designer" }),
  ).toBeChecked();

  await user.click(screen.getByRole("button", { name: "Clear filters" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Any age" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Mentor" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Googler" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Female" })).not.toBeChecked();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    `/database?search=${member.first_name}&page=1`,
  );
});

it("filters by one or more careers listed by the server", async () => {
  vi.mocked(careerSuggestions).mockResolvedValue({
    data: { suggestions: ["Designer", "Engineer, Senior"] },
    request: new Request("http://localhost/api/suggestions/careers"),
    response,
  });
  mockMemberPages([
    {
      ...member,
      member_id: 1,
      email: "engineer@example.com",
      career: "Engineer, Senior",
    },
    {
      ...member,
      member_id: 2,
      email: "designer@example.com",
      career: "Designer",
    },
    { ...member, member_id: 3, email: "none@example.com", career: null },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("none@example.com");

  await user.click(screen.getByRole("button", { name: "Filters" }));
  await user.click(
    await screen.findByRole("checkbox", { name: "Engineer, Senior" }),
  );

  expect(careerSuggestions).toHaveBeenCalledWith(
    expect.objectContaining({ query: { query: "", limit: 50 } }),
  );
  expect(await screen.findByText("1 matching member")).toBeInTheDocument();
  expect(screen.getByText("engineer@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    "career=Engineer%2C+Senior",
  );

  await user.click(screen.getByRole("checkbox", { name: "Designer" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.queryByText("none@example.com")).not.toBeInTheDocument();
  expect(list).toHaveBeenLastCalledWith(
    expect.objectContaining({
      query: expect.objectContaining({
        careers: ["Designer", "Engineer, Senior"],
      }),
    }),
  );

  await user.click(screen.getByRole("checkbox", { name: "Designer" }));
  await user.click(screen.getByRole("checkbox", { name: "Engineer, Senior" }));

  expect(await screen.findByText("none@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).not.toHaveTextContent("career");
});

it("capitalizes career labels and merges spellings that differ only in case", async () => {
  vi.mocked(careerSuggestions).mockResolvedValue({
    data: {
      suggestions: [
        "engineer",
        "Engineer",
        "software engineer 2",
        "Software Engineer 2",
      ],
    },
    request: new Request("http://localhost/api/suggestions/careers"),
    response,
  });
  mockMemberPages([
    { ...member, member_id: 1, email: "lower@example.com", career: "engineer" },
    { ...member, member_id: 2, email: "upper@example.com", career: "Engineer" },
    { ...member, member_id: 3, email: "none@example.com", career: null },
  ]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await screen.findByText("none@example.com");
  await user.click(screen.getByRole("button", { name: "Filters" }));

  expect(
    await screen.findByRole("checkbox", { name: "Software engineer 2" }),
  ).toBeInTheDocument();

  await user.click(screen.getByRole("checkbox", { name: "Engineer" }));

  expect(await screen.findByText("2 matching members")).toBeInTheDocument();
  expect(screen.getByText("lower@example.com")).toBeInTheDocument();
  expect(screen.getByText("upper@example.com")).toBeInTheDocument();

  await user.click(screen.getByRole("checkbox", { name: "Engineer" }));

  expect(await screen.findByText("none@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).not.toHaveTextContent("career");
});

it("shows a failed career lookup, keeps the selection and retries when the menu reopens", async () => {
  vi.mocked(careerSuggestions).mockRejectedValueOnce(new Error("offline"));
  mockMemberPages([member]);

  renderPage(false, "/database?career=Astronaut");
  const user = userEvent.setup();
  const filtersButton = screen.getByRole("button", { name: "Filters" });
  await user.click(filtersButton);

  expect(await screen.findByText("Couldn't load careers")).toBeInTheDocument();
  expect(screen.queryByText("No careers found")).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Astronaut" })).toBeChecked();

  vi.mocked(careerSuggestions).mockResolvedValue({
    data: { suggestions: ["Designer"] },
    request: new Request("http://localhost/api/suggestions/careers"),
    response,
  });
  await user.click(filtersButton);
  await waitFor(() =>
    expect(screen.queryByText("Couldn't load careers")).not.toBeInTheDocument(),
  );
  await user.click(filtersButton);

  expect(
    await screen.findByRole("checkbox", { name: "Designer" }),
  ).toBeInTheDocument();
});

it("searches the server for careers and keeps selected ones while searching", async () => {
  vi.mocked(careerSuggestions).mockImplementation(async (options) => ({
    data: {
      suggestions:
        options?.query?.query === "astro" ? ["Astronaut"] : ["Designer"],
    },
    request: new Request("http://localhost/api/suggestions/careers"),
    response,
  }));
  mockMemberPages([member]);

  renderPage(false, "/database?page=1");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Filters" }));
  await user.click(await screen.findByRole("checkbox", { name: "Designer" }));
  await user.type(
    screen.getByRole("searchbox", { name: "Search careers" }),
    "astro",
  );
  await user.click(await screen.findByRole("checkbox", { name: "Astronaut" }));

  expect(screen.getByRole("checkbox", { name: "Designer" })).toBeChecked();
  expect(careerSuggestions).toHaveBeenLastCalledWith(
    expect.objectContaining({ query: { query: "astro", limit: 50 } }),
  );
  expect(screen.getByLabelText("Current URL")).toHaveTextContent(
    "career=Astronaut&career=Designer",
  );
});

it("keeps a career from the URL removable when the lookup does not list it", async () => {
  mockMemberPages([{ ...member, career: "Designer" }]);

  renderPage(false, "/database?career=Astronaut");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Filters" }));
  const astronaut = await screen.findByRole("checkbox", { name: "Astronaut" });
  expect(astronaut).toBeChecked();

  await user.click(astronaut);

  expect(await screen.findByText("No careers found")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).not.toHaveTextContent("career");
});

it.each(["/database?page=2", "/database?page=2&search=Ada&role=mentor"])(
  "shows a created member through refresh from %s",
  async (entry) => {
    const members = Array.from({ length: 11 }, (_, i) => ({
      ...member,
      member_id: i + 1,
      email: `old${i}@example.com`,
      first_name: "Ada",
      roles: ["mentor" as const],
    }));

    const pending = deferred<MemberListResult>();
    vi.mocked(list)
      .mockResolvedValueOnce(memberList(members.slice(10), 2, members.length))
      .mockReturnValue(pending.promise);

    const created = {
      ...member,
      member_id: 12,
      email: "new@example.com",
      first_name: "Zoe",
      roles: ["mentee" as const],
    };
    vi.mocked(create).mockResolvedValue({ ...savedMember(), data: created });

    renderPage(false, entry);
    await screen.findByText("old10@example.com");

    const user = await openForm();
    await fillForm(user);

    submitForm();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    expect(screen.queryByText("new@example.com")).not.toBeInTheDocument();

    await act(async () => {
      pending.resolve(memberList([created, ...members.slice(0, 9)], 1, 12));
    });

    await waitFor(() =>
      expect(screen.getByLabelText("Current URL")).toHaveTextContent("?page=1"),
    );
    expect(await screen.findByText("new@example.com")).toBeInTheDocument();
  },
);

it("restores a cached server page through history after a failed refresh", async () => {
  const members = Array.from({ length: 21 }, (_, i) => ({
    ...member,
    member_id: i + 1,
    email: `history${i}@example.com`,
  }));
  mockMemberPages(members);
  renderPage(false, "/database?page=2");
  const user = userEvent.setup();
  await screen.findByText("history10@example.com");
  await user.click(screen.getByRole("button", { name: "3" }));
  await screen.findByText("history20@example.com");
  vi.mocked(list).mockRejectedValue(new Error("Refresh failed"));
  await user.click(screen.getByRole("button", { name: "History back" }));
  expect(await screen.findByText("history10@example.com")).toBeInTheDocument();
  expect(
    await screen.findByText("Unable to refresh members"),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("?page=2");
  await user.click(screen.getByRole("button", { name: "History forward" }));
  expect(await screen.findByText("history20@example.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("?page=3");
});

it("previews CSV, cancels to upload, submits bulk once despite a double click and shows row outcomes", async () => {
  const refresh = deferred<MemberListResult>();
  vi.mocked(list)
    .mockResolvedValueOnce(memberList([member]))
    .mockReturnValueOnce(refresh.promise);

  vi.mocked(currentSession).mockResolvedValue({
    data: { user: { isAdmin: true }, csrfToken: "token" },
    response,
  } as never);
  vi.mocked(bulkImport).mockResolvedValue({
    data: {
      results: [
        { index: 0, outcome: "created", member },
        { index: 1, outcome: "failed", error: "Duplicate email" },
      ],
    },
    response,
  } as never);

  renderPage();
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: "Add" }));
  await user.click(
    screen.getByRole("button", { name: "Upload Bulk Member(s)" }),
  );

  expect(
    screen.getByText("Optional columns — leave blank if unused"),
  ).toBeVisible();

  const file = new File([""], "members.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", {
    value: async () =>
      "email,first_name,last_name,role\n\na@b.com,A,B,mentor\na@b.com,A,B,mentee",
  });

  const upload = () => {
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("Missing CSV input");

    return user.upload(input, file);
  };

  await upload();
  await screen.findByText(
    'Ready to import 2 members. Click "Import" to confirm.',
  );

  expect(screen.getByText("File name: members.csv")).toBeInTheDocument();

  const preview = within(screen.getByRole("dialog")).getByRole("table");
  expect(
    within(preview)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0]?.textContent),
  ).toEqual(["3", "4"]);
  expect(within(preview).getByText("mentor")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByText(/Drag.*CSV/i)).toBeInTheDocument();

  await upload();
  const importButton = await screen.findByRole("button", { name: "Import" });
  fireEvent.click(importButton);
  fireEvent.click(importButton);
  await screen.findByText("1 added, 1 failed");

  expect(screen.getByText("Duplicate email")).toBeInTheDocument();
  expect(bulkImport).toHaveBeenCalledTimes(1);
  expect(bulkImport).toHaveBeenCalledWith(
    expect.objectContaining({
      body: {
        members: [
          {
            email: "a@b.com",
            first_name: "A",
            last_name: "B",
            roles: ["mentor"],
          },
          {
            email: "a@b.com",
            first_name: "A",
            last_name: "B",
            roles: ["mentee"],
          },
        ],
        mode: "create",
      },
    }),
  );
  expect(list).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "Back to upload" })).toBeEnabled();

  await user.click(screen.getByRole("button", { name: "Back to upload" }));
  expect(screen.getByLabelText("Choose CSV file")).toBeInTheDocument();

  await act(async () => refresh.resolve(memberList([member])));
});

it("updates existing members when chosen, refreshes an open details panel, and reports each row's outcome", async () => {
  const refresh = deferred<MemberListResult>();
  const untouched = { ...member, member_id: 3, email: "same@example.com" };
  const created = { ...member, member_id: 2, email: "new@example.com" };
  const changed = { ...member, career: "Staff Engineer" };
  vi.mocked(list)
    .mockResolvedValueOnce(memberList([member, untouched]))
    .mockReturnValueOnce(refresh.promise);
  vi.mocked(details)
    .mockResolvedValueOnce({
      ...savedMember(),
      data: { ...member, profile: "Existing notes" },
    })
    .mockResolvedValueOnce({
      ...savedMember(),
      data: { ...changed, profile: "Imported notes" },
    });

  vi.mocked(currentSession).mockResolvedValue({
    data: { user: { isAdmin: true }, csrfToken: "token" },
    response,
  } as never);
  vi.mocked(bulkImport).mockResolvedValue({
    data: {
      results: [
        { index: 0, outcome: "updated", member: changed },
        { index: 1, outcome: "unchanged", member: untouched },
        { index: 2, outcome: "created", member: created },
        { index: 3, outcome: "failed", error: "Duplicate LinkedIn" },
      ],
    },
    response,
  } as never);

  renderPage();
  const user = userEvent.setup();
  await screen.findByText(member.email);

  await user.click(
    screen.getByRole("button", { name: "Show additional info for member 1" }),
  );
  expect(await screen.findByText("Existing notes")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Add" }));
  await user.click(
    screen.getByRole("button", { name: "Upload Bulk Member(s)" }),
  );

  const file = new File([""], "members.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", {
    value: async () =>
      "email,first_name,last_name,career\nperson@example.com,First,Last,Engineer\nsame@example.com,First,Last,\nnew@example.com,N,M,\ntaken@example.com,T,U,",
  });
  await user.upload(screen.getByLabelText("Choose CSV file"), file);

  await user.click(
    await screen.findByRole("checkbox", { name: /Update existing members/ }),
  );
  await screen.findByText(
    'Ready to import 4 members. Click "Import" to confirm.',
  );
  await user.click(screen.getByRole("button", { name: "Import" }));

  await screen.findByText("1 added, 1 updated, 1 unchanged, 1 failed");
  expect(bulkImport).toHaveBeenCalledWith(
    expect.objectContaining({
      body: expect.objectContaining({ mode: "upsert" }),
    }),
  );

  const preview = within(screen.getByRole("dialog")).getByRole("table");
  expect(
    within(preview)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent),
  ).toEqual(["Updated", "Unchanged", "Added", "Duplicate LinkedIn"]);

  expect(screen.queryByText("Staff Engineer")).not.toBeInTheDocument();
  expect(await screen.findByText("Imported notes")).toBeInTheDocument();

  await act(async () =>
    refresh.resolve(memberList([changed, untouched, created])),
  );
  expect(await screen.findByText("Staff Engineer")).toBeInTheDocument();
});

it("preserves import outcomes and marks the last server page stale when refresh fails", async () => {
  const refresh = deferred<MemberListResult>();
  const imported = { ...member, member_id: 2, email: "imported@example.com" };
  vi.mocked(list)
    .mockResolvedValueOnce(memberList([member]))
    .mockReturnValueOnce(refresh.promise);

  vi.mocked(currentSession).mockResolvedValue({
    data: { user: { isAdmin: true }, csrfToken: "token" },
    response,
  } as never);
  vi.mocked(bulkImport).mockResolvedValue({
    data: {
      results: [
        { index: 0, outcome: "created", member: imported },
        { index: 1, outcome: "unchanged", member },
        { index: 2, outcome: "failed", error: "Duplicate email" },
      ],
    },
    response,
  } as never);

  const queryClient = renderPage();
  const filteredKey = listQueryKey({
    query: { query: "Nobody", page: 1, page_size: 10, roles: "" },
  });
  const filteredList = { members: [], total: 1 };
  queryClient.setQueryData(filteredKey, filteredList);
  const user = userEvent.setup();
  await screen.findByText(member.email);

  await user.click(screen.getByRole("button", { name: "Add" }));
  await user.click(
    screen.getByRole("button", { name: "Upload Bulk Member(s)" }),
  );

  const file = new File([""], "members.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", {
    value: async () =>
      "email,first_name,last_name\nimported@example.com,A,B\nperson@example.com,First,Last\nfailed@example.com,C,D",
  });

  await user.upload(screen.getByLabelText("Choose CSV file"), file);
  await user.click(await screen.findByRole("button", { name: "Import" }));

  await screen.findByText("1 added, 1 unchanged, 1 failed");
  expect(screen.getByText("1 member")).toBeInTheDocument();

  await act(async () => refresh.reject(new Error("List refresh failed")));
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  expect(screen.queryByText(imported.email)).not.toBeInTheDocument();
  expect(screen.getByText("Unable to refresh members")).toBeInTheDocument();
  expect(screen.getAllByText(member.email)).toHaveLength(1);
  expect(screen.getByText("1 member")).toBeInTheDocument();
  expect(screen.queryByText("failed@example.com")).not.toBeInTheDocument();
  expect(queryClient.getQueryData(filteredKey)).toEqual(filteredList);
  expect(queryClient.getQueryState(filteredKey)?.isInvalidated).toBe(true);
});

it.each(["invalid date", "oversized file"])(
  "keeps %s on the upload screen without submitting",
  async (scenario) => {
    vi.mocked(list).mockResolvedValue(memberList([member]));

    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(
      screen.getByRole("button", { name: "Upload Bulk Member(s)" }),
    );

    const file = new File(
      [scenario === "oversized file" ? "x".repeat(1024 * 1024 + 1) : ""],
      "members.csv",
      { type: "text/csv" },
    );
    Object.defineProperty(file, "text", {
      value: async () =>
        "email,first_name,last_name,joined_at\na@b.com,A,B,2026-02-30T12:00:00Z",
    });

    await user.upload(screen.getByLabelText("Choose CSV file"), file);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      scenario === "invalid date" ? "Row 2: joined_at" : "1 MB or less",
    );
    expect(
      screen.queryByRole("button", { name: "Import" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Choose CSV file")).toBeInTheDocument();
    expect(bulkImport).not.toHaveBeenCalled();
  },
);

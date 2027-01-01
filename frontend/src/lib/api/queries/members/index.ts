import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  BulkMembers,
  ListData,
  MemberUpdate,
  NewMember,
} from "@/lib/api/generated/types.gen";

import {
  detailsQueryKey,
  listQueryKey,
} from "@/lib/api/generated/@tanstack/react-query.gen";
import {
  archiveMany,
  bulkImport,
  create,
  currentSession,
  details,
  list,
  update,
} from "@/lib/api/generated/sdk.gen";

export const membersPerPage = 10;

const membersKey = listQueryKey();

const uncertainMessages = {
  create:
    "Could not confirm whether the member was added. Reload the page before trying again.",
  update:
    "Could not confirm whether the member was updated. Reload before trying again.",
  archive:
    "Could not confirm whether the members were archived. Reload before trying again.",
  import: "Could not confirm import results. Refresh before retrying.",
} as const;

const duplicateMemberMessage =
  "A member with this email or social account already exists.";

type ApiResult<T> = {
  data?: T | undefined;
  error?: unknown;
  response?: Response | undefined;
};

type CsrfAction = "adding" | "updating" | "archiving";

function apiErrorMessage(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "error" in error &&
    typeof error.error === "string"
  ) {
    return error.error;
  }

  return fallback;
}

function writeFailed(result: ApiResult<unknown>) {
  return result.response === undefined || result.response.status >= 500;
}

async function confirmWrite<T>(
  request: Promise<ApiResult<T>>,
  uncertain: string,
): Promise<ApiResult<T>> {
  return request.catch(() => {
    throw new Error(uncertain);
  });
}

const detailsErrorMessages: Record<number, string> = {
  401: "Your session expired. Please sign in again.",
  403: "You do not have permission to view this member.",
  404: "This member could not be found.",
};

function detailsErrorMessage(status: number | undefined) {
  const message =
    status === undefined ? undefined : detailsErrorMessages[status];

  return message ?? "Unable to load member details. Please try again.";
}

async function fetchMemberDetails(memberId: number, signal: AbortSignal) {
  const result = await details({ path: { member_id: memberId }, signal }).catch(
    () => {
      throw new Error(detailsErrorMessage(undefined));
    },
  );

  if (result.data === undefined) {
    throw new Error(detailsErrorMessage(result.response?.status));
  }

  return result.data;
}

async function fetchMembers(
  query: NonNullable<ListData["query"]>,
  signal: AbortSignal,
) {
  const result = await list({ query, signal });

  if (result.data === undefined) {
    throw new Error(apiErrorMessage(result.error, "Unable to load members"));
  }

  return result.data;
}

async function getAdminCsrfToken(action: CsrfAction) {
  const { data: session } = await currentSession();

  if (session === undefined) {
    throw new Error("Unable to check your session. Please try again.");
  }

  if (session.user?.isAdmin !== true || typeof session.csrfToken !== "string") {
    throw new Error(
      `Please sign in with an admin account before ${action} members.`,
    );
  }

  return session.csrfToken;
}

async function createMember(body: NewMember) {
  const csrfToken = await getAdminCsrfToken("adding");
  const result = await confirmWrite(
    create({ body, headers: { "X-CSRF-Token": csrfToken } }),
    uncertainMessages.create,
  );

  if (result.data !== undefined) {
    return result.data;
  }

  if (writeFailed(result)) {
    throw new Error(uncertainMessages.create);
  }

  throw new Error(
    result.response?.status === 409 ?
      duplicateMemberMessage
    : apiErrorMessage(result.error, "Unable to add member. Please try again."),
  );
}

function updateErrorMessage(result: ApiResult<unknown>) {
  if (writeFailed(result)) {
    return uncertainMessages.update;
  }

  const message = apiErrorMessage(result.error, "Unable to update member.");

  if (result.response?.status !== 409) {
    return message;
  }

  return message.includes("member changed") ?
      "Another admin changed this member. Close and reopen the form to review their changes before saving."
    : duplicateMemberMessage;
}

async function updateMember({
  memberId,
  body,
}: {
  memberId: number;
  body: MemberUpdate;
}) {
  const csrfToken = await getAdminCsrfToken("updating");
  const result = await confirmWrite(
    update({
      headers: { "X-CSRF-Token": csrfToken },
      path: { member_id: memberId },
      body,
    }),
    uncertainMessages.update,
  );

  if (result.data === undefined) {
    throw new Error(updateErrorMessage(result));
  }

  return result.data;
}

async function archiveMembers(memberIds: number[]) {
  const csrfToken = await getAdminCsrfToken("archiving");
  const result = await confirmWrite(
    archiveMany({
      body: { member_ids: memberIds },
      headers: { "X-CSRF-Token": csrfToken },
    }),
    uncertainMessages.archive,
  );

  if (result.data === undefined) {
    throw new Error(
      writeFailed(result) ?
        uncertainMessages.archive
      : apiErrorMessage(result.error, "Unable to archive members."),
    );
  }

  return result.data;
}

async function importMembers(body: BulkMembers) {
  const csrfToken = await getAdminCsrfToken("adding");
  const result = await confirmWrite(
    bulkImport({ body, headers: { "X-CSRF-Token": csrfToken } }),
    uncertainMessages.import,
  );

  if (result.data === undefined) {
    throw new Error(
      writeFailed(result) ?
        uncertainMessages.import
      : apiErrorMessage(result.error, "Unable to import members."),
    );
  }

  return result.data;
}

type MemberListFilters = {
  roles?: string[];
  googler?: boolean;
  genders?: string[];
  careers?: string[];
  minBirthYear?: number | undefined;
  maxBirthYear?: number | undefined;
};

export const useMembersQuery = (
  query: string,
  page = 1,
  filters: MemberListFilters = {},
  enabled = true,
) => {
  const {
    roles = [],
    googler = false,
    genders = [],
    careers = [],
    minBirthYear,
    maxBirthYear,
  } = filters;

  const params = {
    query: query.trim(),
    page,
    page_size: membersPerPage,
    roles: [...roles].sort().join(","),
    ...(googler && { googler }),
    ...(genders.length > 0 && { genders: [...genders].sort().join(",") }),
    ...(careers.length > 0 && { careers: [...careers].sort() }),
    ...(minBirthYear !== undefined && { min_birth_year: minBirthYear }),
    ...(maxBirthYear !== undefined && { max_birth_year: maxBirthYear }),
  };

  return useQuery({
    retry: false,
    enabled,
    queryKey: listQueryKey({ query: params }),
    queryFn: ({ signal }) => fetchMembers(params, signal),
  });
};

export const useMemberDetailsQuery = (memberId: number) => {
  return useQuery({
    queryKey: detailsQueryKey({ path: { member_id: memberId } }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => fetchMemberDetails(memberId, signal),
  });
};

function useRefreshMembers() {
  const queryClient = useQueryClient();

  return async (updatedMemberIds: number[] = []) => {
    await queryClient.cancelQueries({ queryKey: membersKey });

    for (const memberId of updatedMemberIds) {
      void queryClient.invalidateQueries({
        queryKey: detailsQueryKey({ path: { member_id: memberId } }),
      });
    }

    void queryClient.invalidateQueries({ queryKey: membersKey });
  };
}

export const useAddMemberMutation = () => {
  const refreshMembers = useRefreshMembers();

  return useMutation({
    retry: false,
    mutationFn: createMember,
    onSuccess: () => refreshMembers(),
  });
};

export const useUpdateMemberMutation = () => {
  const refreshMembers = useRefreshMembers();

  return useMutation({
    retry: false,
    mutationFn: updateMember,
    onSuccess: (member) => refreshMembers([member.member_id]),
  });
};

export const useArchiveMembersMutation = () => {
  const refreshMembers = useRefreshMembers();

  return useMutation({
    retry: false,
    mutationFn: archiveMembers,
    onSettled: () => refreshMembers(),
  });
};

export const useBulkImportMembersMutation = () => {
  const refreshMembers = useRefreshMembers();

  return useMutation({
    retry: false,
    mutationFn: importMembers,
    onSettled: (data) =>
      refreshMembers(
        (data?.results ?? []).flatMap((result) =>
          result.outcome === "updated" ? [result.member.member_id] : [],
        ),
      ),
  });
};

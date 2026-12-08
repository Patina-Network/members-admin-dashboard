import { useDebouncedValue } from "@mantine/hooks";
import { useSearchParams } from "react-router-dom";

import { isMemberRole } from "@/app/database/_components/shared/memberRoles";
import { useMembersQuery } from "@/lib/api/queries/members";
import { useCanonicalSearchParam } from "@/lib/hooks/useCanonicalSearchParam";

const maxPage = 4294967295;

function parsePage(raw: string | null) {
  const page = Number(raw ?? 1);

  return Number.isSafeInteger(page) && page > 0 && page <= maxPage ? page : 1;
}

function useMemberSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const update = (change: (next: URLSearchParams) => void, replace = true) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);

        change(next);

        return next;
      },
      { replace },
    );
  };

  return {
    search: searchParams.get("search") ?? "",
    roles: searchParams.getAll("role").filter(isMemberRole),
    page: parsePage(searchParams.get("page")),
    setSearch: (value: string) => {
      update((next) => {
        if (value === "") {
          next.delete("search");
        } else {
          next.set("search", value);
        }

        next.set("page", "1");
      });
    },
    setRoles: (value: string[]) => {
      update((next) => {
        next.delete("role");

        for (const role of value.filter(isMemberRole)) {
          next.append("role", role);
        }

        next.set("page", "1");
      });
    },
    setPage: (value: number) => {
      update((next) => {
        next.set("page", String(value));
      }, false);
    },
    showCreatedMember: () => {
      update((next) => {
        next.delete("search");
        next.delete("role");
        next.set("page", "1");
      });
    },
  };
}

export function useMemberTable() {
  const { search, roles, page, ...setters } = useMemberSearchParams();
  const [debouncedSearch] = useDebouncedValue(search, 250);
  const searching = search !== debouncedSearch;
  const members = useMembersQuery(debouncedSearch, page, roles, !searching);
  const loading = members.isPending || searching;
  const pageCount = Math.max(1, members.data?.pages ?? 0);
  const currentPage = Math.min(members.data?.page ?? page, pageCount);

  useCanonicalSearchParam(
    "page",
    String(currentPage),
    members.isSuccess && !members.isFetching && !searching,
  );

  return {
    ...setters,
    members,
    search,
    roles,
    currentPage,
    pageCount,
    visibleMembers: loading ? [] : (members.data?.members ?? []),
    matchingCount: members.data?.matching_total ?? 0,
    hasSearch: search.trim().length > 0,
    loading,
  };
}
export type MemberTable = ReturnType<typeof useMemberTable>;

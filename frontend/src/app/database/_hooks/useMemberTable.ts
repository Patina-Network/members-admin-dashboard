import { useDebouncedValue } from "@mantine/hooks";
import { useSearchParams } from "react-router-dom";

import type { MemberFilters } from "@/app/database/_components/shared/types";

import { isGender } from "@/app/database/_components/shared/memberGender";
import { isMemberRole } from "@/app/database/_components/shared/memberRoles";
import { useMembersQuery } from "@/lib/api/queries/members";
import { useCanonicalSearchParam } from "@/lib/hooks/useCanonicalSearchParam";

const maxPage = 4294967295;

function parsePage(raw: string | null) {
  const page = Number(raw ?? 1);

  return Number.isSafeInteger(page) && page > 0 && page <= maxPage ? page : 1;
}

function parseYear(raw: string) {
  const year = Number(raw);

  return Number.isInteger(year) && year >= 1900 && year <= 2100 ?
      year
    : undefined;
}

function birthYearRange(filters: MemberFilters) {
  const minBirthYear = parseYear(filters.minBirthYear);
  const maxBirthYear = parseYear(filters.maxBirthYear);

  const reversed =
    minBirthYear !== undefined &&
    maxBirthYear !== undefined &&
    minBirthYear > maxBirthYear;

  return reversed ? {} : { minBirthYear, maxBirthYear };
}

function clearFilters(params: URLSearchParams) {
  for (const key of ["role", "gender", "minBirthYear", "maxBirthYear"]) {
    params.delete(key);
  }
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
    filters: {
      roles: searchParams.getAll("role").filter(isMemberRole),
      genders: searchParams.getAll("gender").filter(isGender),
      minBirthYear: searchParams.get("minBirthYear") ?? "",
      maxBirthYear: searchParams.get("maxBirthYear") ?? "",
    },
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
    setFilters: (filters: MemberFilters) => {
      update((next) => {
        clearFilters(next);

        for (const role of filters.roles) {
          next.append("role", role);
        }

        for (const gender of filters.genders) {
          next.append("gender", gender);
        }

        if (filters.minBirthYear !== "") {
          next.set("minBirthYear", filters.minBirthYear);
        }

        if (filters.maxBirthYear !== "") {
          next.set("maxBirthYear", filters.maxBirthYear);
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
        clearFilters(next);
        next.set("page", "1");
      });
    },
  };
}

export function useMemberTable() {
  const { search, filters, page, ...setters } = useMemberSearchParams();
  const [debouncedSearch] = useDebouncedValue(search, 250);
  const searching = search !== debouncedSearch;
  const birthYears = birthYearRange(filters);

  const members = useMembersQuery(
    debouncedSearch,
    page,
    { roles: filters.roles, genders: filters.genders, ...birthYears },
    !searching,
  );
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
    filters,
    hasFilters:
      filters.roles.length > 0 ||
      filters.genders.length > 0 ||
      Object.values(birthYears).some((year) => year !== undefined),
    currentPage,
    pageCount,
    visibleMembers: loading ? [] : (members.data?.members ?? []),
    matchingCount: members.data?.matching_total ?? 0,
    hasSearch: search.trim().length > 0,
    loading,
  };
}
export type MemberTable = ReturnType<typeof useMemberTable>;

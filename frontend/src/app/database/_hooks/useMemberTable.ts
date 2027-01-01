import { useDebouncedValue } from "@mantine/hooks";
import { useSearchParams } from "react-router-dom";

import type { MemberFilters } from "@/app/database/_components/shared/types";

import { isGender } from "@/app/database/_components/shared/memberGender";
import { isMemberRole } from "@/app/database/_components/shared/memberRoles";
import {
  isReversedBirthYearRange,
  isValidBirthYear,
} from "@/app/database/_components/shared/memberValidation";
import { useMembersQuery } from "@/lib/api/queries/members";
import { useCanonicalSearchParam } from "@/lib/hooks/useCanonicalSearchParam";

const maxPage = 4294967295;

function parsePage(raw: string | null) {
  const page = Number(raw ?? 1);

  return Number.isSafeInteger(page) && page > 0 && page <= maxPage ? page : 1;
}

function parseYear(raw: string) {
  const year = Number(raw);

  return isValidBirthYear(year) ? year : undefined;
}

function parseCareers(raw: string[]) {
  const careers = raw.map((career) => career.trim()).filter(Boolean);

  return [...new Set(careers)];
}

function birthYearRange(filters: MemberFilters) {
  return {
    minBirthYear: parseYear(filters.minBirthYear),
    maxBirthYear: parseYear(filters.maxBirthYear),
  };
}

function clearFilters(params: URLSearchParams) {
  for (const key of [
    "role",
    "googler",
    "gender",
    "career",
    "minBirthYear",
    "maxBirthYear",
  ]) {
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
      googler: searchParams.get("googler") === "true",
      genders: searchParams.getAll("gender").filter(isGender),
      careers: parseCareers(searchParams.getAll("career")),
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

        if (filters.googler) {
          next.set("googler", "true");
        }

        for (const gender of filters.genders) {
          next.append("gender", gender);
        }

        for (const career of filters.careers) {
          next.append("career", career);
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
  const reversed = isReversedBirthYearRange(
    filters.minBirthYear,
    filters.maxBirthYear,
  );

  const members = useMembersQuery(
    debouncedSearch,
    page,
    {
      roles: filters.roles,
      googler: filters.googler,
      genders: filters.genders,
      careers: filters.careers,
      ...birthYears,
    },
    !searching && !reversed,
  );
  const loading = searching || (members.isPending && !reversed);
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
      filters.googler ||
      filters.genders.length > 0 ||
      filters.careers.length > 0 ||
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

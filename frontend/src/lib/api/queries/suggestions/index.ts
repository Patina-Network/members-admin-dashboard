import { keepPreviousData, useQuery } from "@tanstack/react-query";

import {
  careerSuggestionsOptions,
  careerSuggestionsQueryKey,
  companySuggestionsQueryKey,
  industrySuggestionsQueryKey,
} from "@/lib/api/generated/@tanstack/react-query.gen";
import {
  careerSuggestions,
  companySuggestions,
  industrySuggestions,
} from "@/lib/api/generated/sdk.gen";

export type SuggestionKind = "careers" | "companies" | "industries";

const sources = {
  careers: { fetch: careerSuggestions, key: careerSuggestionsQueryKey },
  companies: { fetch: companySuggestions, key: companySuggestionsQueryKey },
  industries: { fetch: industrySuggestions, key: industrySuggestionsQueryKey },
} as const;

const maxCareerOptions = 50;

export const useCareerOptionsQuery = (query: string) =>
  useQuery({
    ...careerSuggestionsOptions({ query: { query, limit: maxCareerOptions } }),
    retry: false,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    select: ({ suggestions }) => suggestions,
  });

export const useOptionalSuggestionsQuery = (
  kind: SuggestionKind,
  query: string,
  enabled: boolean,
) => {
  const source = sources[kind];
  const options = { query: { query } };

  return useQuery({
    queryKey: source.key(options),
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await source.fetch({ ...options, signal });
      const suggestionsOrEmptyOnFailure = result.data?.suggestions ?? [];

      return suggestionsOrEmptyOnFailure;
    },
  });
};

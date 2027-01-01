import type { AgeGroup } from "@/app/database/_components/shared/types";

type AgeGroupDetails = { label: string; min: number; max: number | null };

const ageGroups: Record<AgeGroup, AgeGroupDetails> = {
  "17-22": { label: "17–22", min: 17, max: 22 },
  "23-25": { label: "23–25", min: 23, max: 25 },
  "26-34": { label: "26–34", min: 26, max: 34 },
  "35-44": { label: "35–44", min: 35, max: 44 },
  "45-plus": { label: "45+", min: 45, max: null },
};

export const ageGroupOptions = Object.entries(ageGroups).map(
  ([value, { label }]) => ({ value, label }),
);

export function parseAgeGroup(value: string | null): AgeGroup | null {
  return value !== null && isAgeGroup(value) ? value : null;
}

function isAgeGroup(value: string): value is AgeGroup {
  return Object.hasOwn(ageGroups, value);
}

export function birthYearsForAgeGroup(ageGroup: AgeGroup | null) {
  if (ageGroup === null) {
    return {};
  }

  const { min, max } = ageGroups[ageGroup];
  const currentYear = new Date().getUTCFullYear();

  return {
    minBirthYear: max === null ? undefined : currentYear - max,
    maxBirthYear: currentYear - min,
  };
}

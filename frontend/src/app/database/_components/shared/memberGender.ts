import type { Gender } from "@/lib/api/types";

export const genderLabels: Record<Gender, string> = {
  male: "Male",
  female: "Female",
  non_binary: "Non-binary",
  other: "Other",
};

export const genderOptions = Object.entries(genderLabels).map(
  ([value, label]) => ({
    value,
    label,
  }),
);

export function isGender(value: string): value is Gender {
  return Object.hasOwn(genderLabels, value);
}

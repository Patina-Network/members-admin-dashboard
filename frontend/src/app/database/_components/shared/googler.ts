import type { Member } from "@/lib/api/types";

export const googlerLabel = "Googler";

export function isGoogler({ company }: Pick<Member, "company">) {
  return company?.trim().toLowerCase() === "google";
}

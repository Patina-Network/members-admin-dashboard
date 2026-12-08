import { EMPTY_ON_UI } from "@/lib/const";

export function display(value: string | null | undefined) {
  return value === null || value === undefined || value === "" ?
      EMPTY_ON_UI
    : value;
}

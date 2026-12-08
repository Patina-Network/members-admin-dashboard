import { useEffect } from "react";

export function useNotifyChange<T>(value: T, onChange: (value: T) => void) {
  useEffect(() => {
    onChange(value);
  }, [onChange, value]);
}

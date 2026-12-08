import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

export function useCanonicalSearchParam(
  name: string,
  canonical: string,
  ready: boolean,
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const current = searchParams.get(name);

  useEffect(() => {
    if (!ready || current === null || current === canonical) {
      return;
    }

    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);

        next.set(name, canonical);

        return next;
      },
      { replace: true },
    );
  }, [name, canonical, ready, current, setSearchParams]);
}

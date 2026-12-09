import { useMediaQuery } from "@mantine/hooks";
import { useEffect, useRef, useState } from "react";

function place(
  indicator: HTMLElement | null,
  parent: HTMLElement | null,
  button: HTMLElement | undefined,
) {
  if (indicator === null) {
    return;
  }

  if (parent === null || button === undefined) {
    indicator.style.opacity = "0";

    return;
  }

  const buttonRect = button.getBoundingClientRect();
  const parentRect = parent.getBoundingClientRect();

  indicator.style.left = `${buttonRect.left - parentRect.left}px`;
  indicator.style.width = `${buttonRect.width}px`;
  indicator.style.opacity = "1";
}

export function useNavIndicators(activeKey: string) {
  const isMobile = useMediaQuery("(max-width: 768px)");
  const parentRef = useRef<HTMLDivElement>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<string, HTMLAnchorElement>());
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  useEffect(() => {
    place(
      activeRef.current,
      parentRef.current,
      buttonRefs.current.get(activeKey),
    );
  }, [activeKey, isMobile]);

  const enter = (key: string) => {
    setHoveredKey(key);
    place(hoverRef.current, parentRef.current, buttonRefs.current.get(key));
  };

  const leave = () => {
    setHoveredKey(null);
    place(hoverRef.current, parentRef.current, undefined);
  };

  const register = (key: string) => (button: HTMLAnchorElement | null) => {
    if (button === null) {
      buttonRefs.current.delete(key);
    } else {
      buttonRefs.current.set(key, button);
    }
  };

  return { parentRef, hoverRef, activeRef, hoveredKey, enter, leave, register };
}

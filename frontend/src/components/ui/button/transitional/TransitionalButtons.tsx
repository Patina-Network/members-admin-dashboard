import { Box, Button, Group } from "@mantine/core";
import { Link, useLocation } from "react-router-dom";

import classes from "@/components/ui/button/transitional/TransitionalButtons.module.css";
import { useNavIndicators } from "@/lib/hooks/useNavIndicators";
import { themeOverride } from "@/lib/theme";

const highlightedText = themeOverride.colors.dark[9];
const activeBackground = themeOverride.colors.patina[8];

export type NavLink = {
  to: string;
  label: string;
};

export function TransitionalButtons({ buttons }: { buttons: NavLink[] }) {
  const { pathname } = useLocation();
  const { parentRef, hoverRef, activeRef, hoveredKey, enter, leave, register } =
    useNavIndicators(pathname);

  return (
    <Group
      ref={parentRef}
      className={classes.navGroup}
      onMouseLeave={leave}
      wrap="nowrap"
    >
      <Box
        ref={hoverRef}
        className={classes.hoverIndicator}
        style={{ backgroundColor: "white" }}
      />
      <Box
        ref={activeRef}
        className={classes.activeIndicator}
        style={{ backgroundColor: activeBackground }}
      />
      {buttons.map(({ to, label }) => (
        <Button
          variant="transparent"
          component={Link}
          to={to}
          key={to}
          className={classes.navButton}
          onMouseEnter={() => enter(to)}
          ref={register(to)}
          style={{
            color:
              pathname === to || hoveredKey === to ? highlightedText : "white",
          }}
        >
          {label}
        </Button>
      ))}
    </Group>
  );
}

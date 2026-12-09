import type { MotionValue } from "motion/react";

import { Box, Burger, Button, Drawer, Flex, Group, Title } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { motion } from "motion/react";
import { Link } from "react-router-dom";

import type { NavLink } from "@/components/ui/button/transitional/TransitionalButtons";

import { AuthControls } from "@/components/ui/auth/AuthControls";
import { TransitionalButtons } from "@/components/ui/button/transitional/TransitionalButtons";
import { HeaderContainer } from "@/components/ui/header/container/HeaderContainer";
import { MotionBox, MotionText } from "@/components/wrapper/Motion";

const navButtons: NavLink[] = [
  { to: "/", label: "Home" },
  { to: "/database", label: "Database" },
];

type BrandAnimations = {
  logoSize: MotionValue<number>;
  textOpacity: MotionValue<number>;
  textWidth: MotionValue<string>;
  fontSize: MotionValue<string>;
};

function HeaderBrand({
  logoSize,
  textOpacity,
  textWidth,
  fontSize,
}: BrandAnimations) {
  return (
    <Link to="/">
      <Group>
        <motion.img
          src="/logo.svg"
          style={{ width: logoSize, height: logoSize }}
          alt="Logo"
        />
        <MotionBox
          style={{
            opacity: textOpacity,
            maxWidth: textWidth,
            overflow: "hidden",
          }}
        >
          <Title>
            <MotionText
              inherit
              variant="gradient"
              gradient={{ from: "patina.4", to: "patina.8" }}
              style={{ fontSize }}
            >
              Members Admin Dashboard
            </MotionText>
          </Title>
        </MotionBox>
      </Group>
    </Link>
  );
}

function NavDrawer({
  opened,
  onClose,
}: {
  opened: boolean;
  onClose: () => void;
}) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      withCloseButton={false}
      size="50%"
      title="Navigation"
      styles={{
        header: {
          justifyContent: "center",
        },
        title: {
          textAlign: "center",
          fontWeight: 700,
          fontSize: "var(--mantine-font-size-lg)",
          marginBottom: "var(--mantine-spacing-xs)",
        },
      }}
    >
      <Flex direction="column" align="center" gap="xs" w="100%">
        {navButtons.map(({ to, label }) => (
          <Button
            component={Link}
            to={to}
            size="compact-md"
            variant="transparent"
            fullWidth
            key={to}
            onClick={onClose}
          >
            {label}
          </Button>
        ))}
        <Flex justify="center" w="100%" mt="xs">
          <AuthControls />
        </Flex>
      </Flex>
    </Drawer>
  );
}

export function Header() {
  const [drawerOpened, { toggle: toggleDrawer, close: closeDrawer }] =
    useDisclosure(false);

  return (
    <>
      <HeaderContainer>
        {(animations) => (
          <>
            <HeaderBrand {...animations} />
            <Box visibleFrom="sm">
              <TransitionalButtons buttons={navButtons} />
            </Box>
            <Group visibleFrom="sm">
              <AuthControls />
            </Group>
            <Burger
              aria-label="Menu button"
              opened={drawerOpened}
              onClick={toggleDrawer}
              hiddenFrom="sm"
            />
          </>
        )}
      </HeaderContainer>
      <NavDrawer opened={drawerOpened} onClose={closeDrawer} />
    </>
  );
}

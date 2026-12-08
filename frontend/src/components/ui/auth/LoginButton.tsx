import { Button } from "@mantine/core";
import { FaMicrosoft } from "react-icons/fa";

export function LoginButton(props: { className?: string }) {
  return (
    <Button
      component="a"
      href="/api/auth/login"
      leftSection={<FaMicrosoft size={14} />}
      fullWidth
      radius="md"
      {...props}
    >
      Sign in with Microsoft
    </Button>
  );
}

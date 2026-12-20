"use client";

import { Moon, Sun } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/lib/theme";

export function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <Button
      variant="secondary"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      icon={dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
      onClick={toggle}
      className="w-36 px-0"
    />
  );
}

"use client";

import { Icon } from "@/components/ui/Icon";
import { useTheme } from "@/lib/preferences/store";

/** The moon (or sun, in dark) in the top bar: flips the colour theme for this device. */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="sb-round-btn sb-theme-toggle"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <Icon name={dark ? "sun" : "moon"} size={20} />
    </button>
  );
}

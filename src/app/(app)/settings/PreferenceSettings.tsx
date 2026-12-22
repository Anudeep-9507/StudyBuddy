"use client";

import { Button, Card } from "@/components/ui";
import { useTheme } from "@/lib/preferences/store";

export function PreferenceSettings() {
  const [theme, setTheme] = useTheme();
  return (
    <Card title="Appearance" subtitle="Dark is easier on the eyes for late-night study.">
      <div className="sb-option-row" role="group" aria-label="Theme">
        <Button variant="ghost" icon="sun" selected={theme === "light"} onClick={() => setTheme("light")}>
          Light
        </Button>
        <Button variant="ghost" icon="moon" selected={theme === "dark"} onClick={() => setTheme("dark")}>
          Dark
        </Button>
      </div>
    </Card>
  );
}

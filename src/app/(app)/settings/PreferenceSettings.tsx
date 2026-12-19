"use client";

import { Button, Card } from "@/components/ui";
import { useBuddyPreference, useTheme } from "@/lib/preferences/store";

export function PreferenceSettings() {
  const [theme, setTheme] = useTheme();
  const [buddy, setBuddy] = useBuddyPreference();
  return (
    <>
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
      <Card title="Buddy" subtitle="Your study companion. He never talks during focus.">
        <div className="sb-option-row" role="group" aria-label="Buddy">
          <Button variant="ghost" selected={buddy === "show"} onClick={() => setBuddy("show")}>
            Show and talk
          </Button>
          <Button variant="ghost" selected={buddy === "muted"} onClick={() => setBuddy("muted")}>
            Show, no speech
          </Button>
          <Button variant="ghost" selected={buddy === "hidden"} onClick={() => setBuddy("hidden")}>
            Hide Buddy
          </Button>
        </div>
      </Card>
    </>
  );
}

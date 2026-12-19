import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { PreferenceSettings } from "./PreferenceSettings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Screen title="Settings">
      <PreferenceSettings />
    </Screen>
  );
}

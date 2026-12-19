import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { Skeleton } from "@/components/ui";
import { AccountSettings } from "./AccountSettings";
import { PreferenceSettings } from "./PreferenceSettings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Screen title="Settings">
      <Suspense fallback={<Skeleton lines={1} label="Loading your account" />}>
        <AccountSettings />
      </Suspense>
      <PreferenceSettings />
    </Screen>
  );
}

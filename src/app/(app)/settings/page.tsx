import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { ExamSettings } from "@/components/exam/ExamSettings";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadExam } from "@/lib/study-loop/server/exam";
import { AccountSettings } from "./AccountSettings";
import { AlarmSettings } from "./AlarmSettings";
import { BuddySettings } from "./BuddySettings";
import { PreferenceSettings } from "./PreferenceSettings";
import { SettingsTabs } from "./SettingsTabs";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Screen wide title="Settings" lead="Your account and exam, how StudyBuddy looks, alarms and reminders, and how Buddy behaves.">
      <SettingsTabs
        tabs={[
          {
            id: "account",
            label: "Account",
            icon: "users",
            hint: "Sign-in and your exam",
            panel: (
              <>
                <Suspense fallback={<Skeleton lines={1} label="Loading your account" />}>
                  <AccountSettings />
                </Suspense>
                <Suspense fallback={<Skeleton lines={1} label="Loading your exam" />}>
                  <Toaster>
                    <LoadedExam />
                  </Toaster>
                </Suspense>
              </>
            ),
          },
          { id: "appearance", label: "Appearance", icon: "sun", hint: "Light or dark", panel: <PreferenceSettings /> },
          { id: "alarm", label: "Notifications", icon: "bell", hint: "Alarm and slot reminders", panel: <AlarmSettings /> },
          { id: "buddy", label: "Buddy", icon: "sparkle", hint: "Size, moving, talking", panel: <BuddySettings /> },
        ]}
      />
    </Screen>
  );
}

async function LoadedExam() {
  return <ExamSettings {...await loadExam()} />;
}

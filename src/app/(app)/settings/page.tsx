import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { ExamSettings } from "@/components/exam/ExamSettings";
import { Toaster } from "@/components/study-loop/Toaster";
import { TestSettings } from "@/components/tests/TestSettings";
import { Skeleton } from "@/components/ui";
import { loadExam } from "@/lib/study-loop/server/exam";
import { loadTestAnswer } from "@/lib/study-loop/server/test-tracker";
import { AccountSettings } from "./AccountSettings";
import { AlarmSettings } from "./AlarmSettings";
import { BuddySettings } from "./BuddySettings";
import { PreferenceSettings } from "./PreferenceSettings";
import { SettingsTabs } from "./SettingsTabs";
import { TourSettings } from "./TourSettings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Screen wide title="Settings" lead="Your account, exam and tests, how StudyBuddy looks, alarms and reminders, and how Buddy behaves.">
      <SettingsTabs
        tabs={[
          {
            id: "account",
            label: "Account",
            icon: "users",
            hint: "Sign-in, tour, exam and tests",
            panel: (
              <>
                <Suspense fallback={<Skeleton lines={1} label="Loading your account" />}>
                  <AccountSettings />
                </Suspense>
                <TourSettings />
                <Suspense fallback={<Skeleton lines={1} label="Loading your exam" />}>
                  <Toaster>
                    <LoadedExam />
                  </Toaster>
                </Suspense>
                <Suspense fallback={<Skeleton lines={1} label="Loading your tests setting" />}>
                  <Toaster>
                    <LoadedTests />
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

async function LoadedTests() {
  return <TestSettings answer={await loadTestAnswer()} />;
}

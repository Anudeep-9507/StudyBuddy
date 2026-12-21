import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { ExamSettings } from "@/components/exam/ExamSettings";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadExam } from "@/lib/study-loop/server/exam";
import { AccountSettings } from "./AccountSettings";
import { PreferenceSettings } from "./PreferenceSettings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Screen wide title="Settings" lead="Your account, how StudyBuddy looks, and how Buddy behaves.">
      <div className="sl-settings">
        <Suspense fallback={<Skeleton lines={1} label="Loading your account" />}>
          <AccountSettings />
        </Suspense>
        <Suspense fallback={<Skeleton lines={1} label="Loading your exam" />}>
          <Toaster>
            <LoadedExam />
          </Toaster>
        </Suspense>
        <PreferenceSettings />
      </div>
    </Screen>
  );
}

async function LoadedExam() {
  return <ExamSettings {...await loadExam()} />;
}

import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Screen } from "@/components/shell/Screen";
import { ExamSettings } from "@/components/exam/ExamSettings";
import { Toaster } from "@/components/study-loop/Toaster";
import { TestSettings } from "@/components/tests/TestSettings";
import { Card, Skeleton } from "@/components/ui";
import { loadPrivacy } from "@/lib/rooms/server/queries";
import { loadExam } from "@/lib/study-loop/server/exam";
import { countMastered } from "@/lib/study-loop/server/mastered";
import { loadStreak } from "@/lib/study-loop/server/streak";
import { loadTestAnswer } from "@/lib/study-loop/server/test-tracker";
import { AccountSettings } from "./AccountSettings";
import { AdminSettings } from "./AdminSettings";
import { AdvancedSettings } from "./AdvancedSettings";
import { BuddySettings } from "./BuddySettings";
import { GoalSettings } from "./GoalSettings";
import { NotificationSettings } from "./NotificationSettings";
import { PreferenceSettings } from "./PreferenceSettings";
import { StreakModeSettings } from "./StreakModeSettings";
import { RoomPrivacySettings } from "./RoomPrivacySettings";
import { RoomSettings } from "./RoomSettings";
import { SettingsTabs } from "./SettingsTabs";
import { SoundSettings } from "./SoundSettings";
import { TourSettings } from "./TourSettings";
import { UsernameSettings } from "./UsernameSettings";

export const metadata: Metadata = { title: "Settings" };

/** Always read again: settings are saved from the browser, which doesn't empty the router's memory (see next.config.ts). */
export const unstable_dynamicStaleTime = 0;

export default function SettingsPage() {
  return (
    <Screen wide title="Settings" lead="Pick a section to see what you can change there.">
      <SettingsTabs
        tabs={[
          {
            id: "account",
            label: "Account",
            icon: "user",
            hint: "Username, log out",
            panel: (
              <>
                <Suspense fallback={<Skeleton lines={1} label="Loading your account" />}>
                  <AccountSettings />
                </Suspense>
                <Part loading="Loading your username">
                  <UsernameSettings />
                </Part>
                <Suspense fallback={null}>
                  <AdminSettings />
                </Suspense>
                <Suspense fallback={<Skeleton lines={1} label="Loading advanced settings" />}>
                  <LoadedAdvanced />
                </Suspense>
              </>
            ),
          },
          {
            id: "goal",
            label: "Goal and streak",
            icon: "flame",
            hint: "Daily goal, streak mode",
            panel: (
              <>
                <Part loading="Loading your daily goal">
                  <GoalSettings />
                </Part>
                <Part loading="Loading your streak mode">
                  <LoadedStreakMode />
                </Part>
              </>
            ),
          },
          {
            id: "exam",
            label: "Exam and tests",
            icon: "flag",
            hint: "Countdown, test tracker",
            panel: (
              <Part loading="Loading your exam and tests" lines={3}>
                <LoadedExamAndTests />
              </Part>
            ),
          },
          {
            id: "rooms",
            label: "Study rooms",
            icon: "users",
            hint: "Joining, what others see",
            cards: ["room-privacy"],
            panel: (
              <Part loading="Loading your study room settings" lines={3}>
                <LoadedRooms />
              </Part>
            ),
          },
          { id: "notifications", label: "Notifications", icon: "bell", hint: "Alerts, slot reminders", panel: <NotificationSettings /> },
          { id: "sounds", label: "Sounds", icon: "sound", hint: "Volume, timer, alarm", panel: <SoundSettings /> },
          { id: "appearance", label: "Appearance", icon: "sun", hint: "Light or dark", panel: <PreferenceSettings /> },
          {
            id: "buddy",
            label: "Buddy",
            icon: "sparkle",
            hint: "Size, talking, tour",
            panel: (
              <>
                <BuddySettings />
                <TourSettings />
              </>
            ),
          },
        ]}
      />
    </Screen>
  );
}

/** Cards that load on their own and can show a toast. */
function Part({ loading, lines = 1, children }: { loading: string; lines?: number; children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton lines={lines} label={loading} />}>
      <Toaster>{children}</Toaster>
    </Suspense>
  );
}

/** In place of a section with nothing to show, which only happens when reading it failed. */
function NotLoaded({ title }: { title: string }) {
  return <Card title={title} subtitle={"This didn\u2019t load. Refresh the page to try again."} />;
}

/** Left out while the database can't say the mode, as before the streak_mode migration. */
async function LoadedStreakMode() {
  const streak = await loadStreak();
  return streak?.mode ? <StreakModeSettings initial={streak} /> : null;
}

/** Each card is left out while the database can't say, as before the focus_rooms and lively_rooms migrations. */
async function LoadedRooms() {
  const [streak, privacy] = await Promise.all([loadStreak(), loadPrivacy()]);
  const seats = streak?.autoRoom !== undefined;
  if (!seats && !privacy) return <NotLoaded title="Study rooms" />;
  return (
    <>
      {seats && <RoomSettings initial={streak} />}
      {privacy && <RoomPrivacySettings {...privacy} />}
    </>
  );
}

async function LoadedExamAndTests() {
  const [exam, answer] = await Promise.all([loadExam(), loadTestAnswer()]);
  if (!exam.plan && !answer) return <NotLoaded title="Exam and tests" />;
  return (
    <>
      <ExamSettings {...exam} />
      <TestSettings answer={answer} />
    </>
  );
}

/** What Buddy brings up if they ask to delete their account. */
async function LoadedAdvanced() {
  const [{ today, plan }, mastered] = await Promise.all([loadExam(), countMastered()]);
  return <AdvancedSettings together={{ today, exam: plan?.status === "set" ? plan.exam : null, mastered }} />;
}

import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Planner" };

export default function PlannerPage() {
  return (
    <Screen title="Planner" lead="To-dos, study targets and the blocks that make up your day.">
      <EmptyState
        icon="calendar"
        title="Your plan will appear here"
        body="Set a daily goal and schedule study blocks, revisions and tasks."
      />
    </Screen>
  );
}

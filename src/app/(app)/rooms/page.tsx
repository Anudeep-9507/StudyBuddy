import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Rooms" };

export default function RoomsPage() {
  return (
    <Screen title="Rooms" lead="Your study group, your partners, and live rooms with silent focus and breaks.">
      <EmptyState
        icon="users"
        title="Study with others"
        body="Join a group or a live room to see who's studying and keep each other on track."
      />
    </Screen>
  );
}

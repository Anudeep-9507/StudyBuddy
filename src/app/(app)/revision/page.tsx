import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Revision" };

export default function RevisionPage() {
  return (
    <Screen title="Revision" lead="Your revision calendar: what's due, what's coming up, and what you've revised.">
      <EmptyState
        icon="later"
        title="Nothing to revise yet"
        body="When you finish a topic, its revisions are planned here automatically."
      />
    </Screen>
  );
}

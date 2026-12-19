import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Syllabus" };

export default function SyllabusPage() {
  return (
    <Screen title="Syllabus" lead="Subjects, chapters and topics, with how much you've covered and revised.">
      <EmptyState
        icon="book"
        title="Your syllabus will appear here"
        body="Add a subject, then its chapters and topics. Marking a topic done schedules its revisions."
      />
    </Screen>
  );
}

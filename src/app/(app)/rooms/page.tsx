import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/shell/Screen";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Rooms" };

export default function RoomsPage() {
  return (
    <Screen title="Rooms" lead="Your study group, your partners, and live rooms with silent focus and breaks.">
      <EmptyState
        icon="users"
        title="Study rooms aren't open yet"
        body="Groups, partners and live rooms will appear here. Until then, your timer on Today keeps your sessions on track."
        action={
          <Link className="sb-btn sb-btn-soft sb-btn-md" href="/today">
            Go to Today
          </Link>
        }
      />
    </Screen>
  );
}

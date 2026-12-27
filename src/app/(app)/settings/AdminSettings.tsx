import Link from "next/link";
import { Toaster } from "@/components/study-loop/Toaster";
import { Card } from "@/components/ui";
import { isAdmin } from "@/lib/admin/server";
import { readDemo } from "@/lib/rooms/reads";
import { createClient } from "@/lib/supabase/server";
import { DemoSettings } from "./DemoSettings";

/** The way to the admin dashboard, and the switch for demo people, for admins. Nothing for anyone else. */
export async function AdminSettings() {
  if (!(await isAdmin())) return null;
  const demo = await readDemo(await createClient());
  return (
    <Card
      title="Admin"
      subtitle="Students, rooms, feedback and announcements."
      action={
        <Link className="sb-btn sb-btn-soft sb-btn-md" href="/admin" style={{ textDecoration: "none" }}>
          Open dashboard
        </Link>
      }
    >
      <Toaster>
        <DemoSettings key={String(demo)} shown={demo} />
      </Toaster>
    </Card>
  );
}

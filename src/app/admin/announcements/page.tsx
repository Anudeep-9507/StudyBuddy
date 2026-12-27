import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { dateOf } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import type { AdminAnnouncement } from "@/lib/admin/types";
import { getViewer } from "@/lib/auth/viewer";
import { AnnounceForm, LiveAnnouncement } from "./Announce";

export const metadata: Metadata = { title: "Announcements" };
export const unstable_dynamicStaleTime = 0;

export default function AnnouncementsPage() {
  return (
    <>
      <div>
        <h1 className="ad-h1">Announcements</h1>
        <p className="ad-lead">One line at the top of every page, for everyone logged in. They can close it.</p>
      </div>
      <Suspense fallback={<Skeleton lines={5} label="Loading announcements" />}>
        <Announcements />
      </Suspense>
    </>
  );
}

async function Announcements() {
  const [all, viewer] = await Promise.all([adminRead<AdminAnnouncement[]>("admin_announcements"), getViewer()]);
  const live = all.find((a) => a.live);
  const past = all.filter((a) => !a.live);
  return (
    <div className="ad-two">
      <div className="ad-stack">
        {live && <LiveAnnouncement message={live.message} until={dateOf(live.until, viewer.timezone)} />}
        <AnnounceForm replaces={Boolean(live)} />
      </div>
      <section className="st-card" aria-label="Earlier">
        <h2 className="st-card-title">Earlier</h2>
        {past.length === 0 ? (
          <p className="ad-none">None yet.</p>
        ) : (
          <ul className="ad-lines">
            {past.map((a) => (
              <li key={a.id}>
                <span>{a.message}</span>
                <span className="st-meta">{dateOf(a.from, viewer.timezone)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

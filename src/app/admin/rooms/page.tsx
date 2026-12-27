import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AvatarStack, EmptyState, Icon, Skeleton } from "@/components/ui";
import { ago } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import type { AdminRoom } from "@/lib/admin/types";
import { getViewer } from "@/lib/auth/viewer";
import { RoomActions } from "./RoomActions";

export const metadata: Metadata = { title: "Rooms" };
export const unstable_dynamicStaleTime = 0;

export default function RoomsPage() {
  return (
    <>
      <div>
        <h1 className="ad-h1">Rooms</h1>
        <p className="ad-lead">Private rooms don&rsquo;t show their name or who is inside.</p>
      </div>
      <Suspense fallback={<Skeleton lines={6} label="Loading rooms" />}>
        <Rooms />
      </Suspense>
    </>
  );
}

async function Rooms() {
  const [rooms, viewer] = await Promise.all([adminRead<AdminRoom[]>("admin_rooms"), getViewer()]);
  const now = new Date();
  if (!rooms.length)
    return (
      <div className="st-card">
        <EmptyState icon="users" title="No rooms right now" body="The Common Room opens when the first person focuses." />
      </div>
    );
  return (
    <ul className="st-card ad-list">
      {rooms.map((r) => (
        <li key={r.id}>
          <span className="ad-list-icon">
            <Icon name={r.private ? "lock" : r.common ? "house" : "globe"} size={18} />
          </span>
          <div className="ad-list-words">
            <strong>{r.name ?? "Private room"}</strong>
            <span>
              {r.common ? (
                "Everyone\u2019s room"
              ) : (
                <>
                  Hosted by{" "}
                  {r.host ? (
                    <Link className="sb-link" href={`/admin/students/${r.host.id}`}>
                      {r.host.name}
                    </Link>
                  ) : (
                    "nobody"
                  )}
                  , opened {ago(r.created, now, viewer.timezone).toLowerCase()}
                </>
              )}
            </span>
          </div>
          {r.people.length > 0 && <AvatarStack people={r.people.map((p) => ({ name: p.name, src: p.avatarUrl ?? undefined }))} total={r.seated} />}
          <span className="ad-list-count">
            {r.seated} of {r.capacity} seats
          </span>
          {!r.common && <RoomActions room={{ id: r.id, name: r.name, host: r.host?.name ?? null, seated: r.seated }} />}
        </li>
      ))}
    </ul>
  );
}

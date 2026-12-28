"use client";

import { Suspense, use, useEffect } from "react";
import { usePathname } from "next/navigation";
import { reactionsTo } from "@/lib/rooms/lively";
import { markReactions, useReactionsSeen } from "@/lib/rooms/reactions-seen";
import { useRoom } from "@/lib/rooms/store";
import { useServerClock } from "@/lib/study-loop/clock";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import type { NavCounts } from "@/lib/study-loop/nav-counts";
import { useViewer } from "./ViewerProvider";

/** Quiet: how much is on their plate. New: waits for them. Late: should have been done before today. */
type Tone = "quiet" | "new" | "late";
type Counts = Promise<NavCounts>;

const some = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);

/** The number on a tab, with its meaning on hover and for screen readers. Nothing at zero, and nothing while it loads. */
export function TabCount({ href, counts }: { href: string; counts: Counts }) {
  return <Suspense fallback={null}>{href === "/rooms" ? <RoomsCount counts={counts} /> : <PageCount href={href} counts={counts} />}</Suspense>;
}

function PageCount({ href, counts }: { href: string; counts: Counts }) {
  const c = use(counts);
  if (href === "/today") return <Count n={c.slots} tone="quiet" says={`${c.slots === 1 ? "slot" : "slots"} left today`} />;
  if (href === "/syllabus") return <Count n={c.started} tone="quiet" says="in progress" />;
  if (href === "/revision") return <Count n={c.due} tone="new" says="due today" />;
  if (href === "/calendar") return <Count n={c.overdue} tone="late" says="overdue" />;
  return null;
}

/**
 * Friend requests, requests to study side by side, and who reacted to them since they last looked at Rooms. What
 * comes from the room waits while they focus, like its messages do (RoomCues).
 */
function RoomsCount({ counts }: { counts: Counts }) {
  const { requests } = use(counts);
  const { id: user } = useViewer();
  const { room } = useRoom();
  const onRooms = usePathname() === "/rooms";
  const now = useServerClock();
  const focus = useSharedFocus();
  const seen = useReactionsSeen(user);

  const newest = room?.events ? (room.events.at(-1)?.id ?? 0) : null;
  const looking = onRooms && now !== null && document.visibilityState === "visible";
  useEffect(() => {
    // What happened before this browser first looked is no news.
    if (newest !== null && (looking || seen === null)) markReactions(user, newest);
  }, [newest, looking, seen, user]);

  const focusing = focus !== null && now !== null && focusState(focus, now).phase === "focus";
  const live = room && !focusing ? room : null;
  const asks = live?.pairAsks?.length ?? 0;
  const reactions = live && !looking && seen !== null ? reactionsTo(live, user, seen) : 0;
  const says = [...some(requests, "friend request"), ...some(asks, "study request"), ...some(reactions, "reaction")].join(", ");
  return <Count n={requests + asks + reactions} tone="new" says={says} whole />;
}

/** `whole`: `says` has the numbers in it already. */
function Count({ n, tone, says, whole = false }: { n: number; tone: Tone; says: string; whole?: boolean }) {
  if (!n) return null;
  const text = whole ? says : `${n} ${says}`;
  return (
    <span className="sb-tab-about" title={text}>
      <span className={`sb-tab-count is-${tone}`} aria-hidden="true">
        {n > 99 ? "99+" : n}
      </span>
      <span className="sr-only">, {text}</span>
    </span>
  );
}

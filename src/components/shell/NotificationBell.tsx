"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { REMINDER } from "@/components/share/reminder-lines";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSheetDrag } from "@/lib/phone";
import { markNotices, useNotificationPermission, useReadNotices } from "@/lib/preferences/notices";
import { useFriendInvites } from "@/lib/rooms/friend-invites";
import { readSettings, useSettings } from "@/lib/preferences/settings";
import { openShare, useBellReminder } from "@/lib/share/store";
import { everySecond, notify } from "@/lib/study-loop/alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { localDate } from "@/lib/study-loop/dates";
import { buildNotices, isOnBreak, type Notice, type NoticeData } from "@/lib/study-loop/notices";
import { useDismiss } from "./useDismiss";

const ICON: Record<Notice["kind"], IconName> = { slot: "clock", revision: "later", timer: "timer", streak: "snowflake", friend: "users" };

/**
 * The bell in the top bar. Opens the notification list and sends browser notifications when a slot is about to
 * start. It also leaves the marker that turns the page red during a break. The alarm is TimerAlarm's.
 */
export function NotificationBell({ data: loaded }: { data: NoticeData }) {
  const [roomInvites, readInvites] = useFriendInvites(loaded.viewerId, loaded.roomInvites);
  const data = { ...loaded, roomInvites };
  const [settings] = useSettings();
  const read = useReadNotices();
  const now = useServerClock();
  const notices = now === null ? [] : buildNotices(data, now, settings.slotReminder);
  const unread = notices.filter((n) => !read.includes(n.id));
  // One of Buddy's sharing reminders, for the rest of its day. No dot: it can wait.
  const waiting = useBellReminder(data.viewerId);
  const reminder = now !== null && settings.shareReminders && waiting?.day === localDate(new Date(now), data.timeZone) ? waiting.kind : null;
  const [open, setOpen] = useState(false);
  /** The ones that were new when the list was opened, which keep their dot while it is open. */
  const [fresh, setFresh] = useState<string[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const panelId = useId();
  const drag = useSheetDrag(panel, () => setOpen(false));

  useEffect(() => serverClock.sync(data.serverNow), [data.serverNow]);

  const onTick = useEffectEvent(() => {
    const at = serverClock.now();
    const due = buildNotices(data, at, readSettings().slotReminder).filter((n) => n.push);
    const allowed = "Notification" in window && Notification.permission === "granted";
    if (allowed && due.length) {
      const send = markNotices("sent", due.map((n) => n.id));
      for (const n of due) if (send.includes(n.id)) notify(n.title, n.body, { tag: n.id, always: true });
    }
  });
  const watching = data.slots.length > 0 || roomInvites.length > 0;
  useEffect(() => {
    if (!watching) return;
    onTick();
    return everySecond(() => onTick());
  }, [watching]);

  useDismiss(open, wrap, button, () => setOpen(false));

  const toggle = () => {
    if (!open) {
      const ids = unread.map((n) => n.id);
      setFresh(ids);
      markNotices("read", ids);
      void readInvites();
    }
    setOpen(!open);
  };

  return (
    <div className="sb-notices" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="sb-round-btn sb-round-btn-ink sb-bell"
        aria-label={unread.length ? `Notifications, ${unread.length} new` : "Notifications"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        <Icon name="bell" size={20} />
        {unread.length > 0 && <span className="sb-bell-dot" aria-hidden="true" />}
      </button>
      {open && <div className="sb-notice-scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
      {open && (
        <section ref={panel} id={panelId} className="sb-notice-panel" aria-label="Notifications">
          <h2 className="sb-notice-heading" {...drag}>
            Notifications
          </h2>
          {notices.length || reminder ? (
            <ul className="sb-notice-list">
              {notices.map((n) => (
                <li key={n.id}>
                  <Link href={n.href} className="sb-notice" onClick={() => setOpen(false)}>
                    <span className="sb-notice-icon" aria-hidden="true">
                      <Icon name={ICON[n.kind]} size={16} />
                    </span>
                    <span className="sb-notice-text">
                      <span className="sb-notice-title">
                        {n.title}
                        {fresh.includes(n.id) && <span className="sr-only"> (new)</span>}
                      </span>
                      <span className="sb-notice-body">{n.body}</span>
                    </span>
                    {fresh.includes(n.id) && <span className="sb-notice-dot" aria-hidden="true" />}
                  </Link>
                </li>
              ))}
              {reminder && (
                <li>
                  <button
                    type="button"
                    className="sb-notice"
                    onClick={() => {
                      setOpen(false);
                      openShare({ kind: reminder });
                    }}
                  >
                    <span className="sb-notice-icon" aria-hidden="true">
                      <Icon name={REMINDER[reminder].icon} size={16} />
                    </span>
                    <span className="sb-notice-text">
                      <span className="sb-notice-title">{REMINDER[reminder].title}</span>
                      <span className="sb-notice-body">{REMINDER[reminder].body}</span>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <EmptyState compact icon="bell" title="All caught up" body="Slots about to start, revisions due, friend requests and invites show up here." />
          )}
          <PermissionFoot onLeave={() => setOpen(false)} />
        </section>
      )}
      {now !== null && isOnBreak(data.session, now) && <span className="sb-break-marker" hidden />}
    </div>
  );
}

function PermissionFoot({ onLeave }: { onLeave: () => void }) {
  const [permission, ask] = useNotificationPermission();
  return (
    <div className="sb-notice-foot">
      {permission === "default" ? (
        <Button size="sm" variant="soft" icon="bell" onClick={ask}>
          Turn on browser alerts
        </Button>
      ) : (
        <span className="sb-hint">
          {permission === "granted"
            ? "Browser alerts are on"
            : permission === "denied"
              ? "Browser alerts are blocked in your site settings"
              : "This browser has no alerts"}
        </span>
      )}
      <Link
        href="/settings#notifications"
        className="st-link"
        onClick={(e) => {
          onLeave();
          // Already there: only the browser's own jump tells the page which section to open.
          if (window.location.pathname !== "/settings" || e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          window.location.hash = "notifications";
        }}
      >
        Settings
      </Link>
    </div>
  );
}

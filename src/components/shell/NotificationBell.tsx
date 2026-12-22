"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { markNotices, useNotificationPermission, useReadNotices } from "@/lib/preferences/notices";
import { readSettings, useSettings } from "@/lib/preferences/settings";
import { everySecond, notify, ringAlarm } from "@/lib/study-loop/alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { buildNotices, isOnBreak, timerCue, timerStage, type Notice, type NoticeData } from "@/lib/study-loop/notices";

const ICON: Record<Notice["kind"], IconName> = { slot: "clock", revision: "later", timer: "timer" };

/**
 * The bell in the top bar. Opens the notification list, sends browser notifications when a slot is about to start,
 * and, on every screen but Today (which has its own alarms), rings when the running timer moves on. It also leaves
 * the marker that turns the page red during a break.
 */
export function NotificationBell({ data }: { data: NoticeData }) {
  const pathname = usePathname();
  const [settings] = useSettings();
  const read = useReadNotices();
  const now = useServerClock();
  const notices = now === null ? [] : buildNotices(data, now, settings.slotReminder);
  const unread = notices.filter((n) => !read.includes(n.id));
  const [open, setOpen] = useState(false);
  /** The ones that were new when the list was opened, which keep their dot while it is open. */
  const [fresh, setFresh] = useState<string[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => serverClock.sync(data.serverNow), [data.serverNow]);

  const stage = useRef<{ session: string; stage: string } | null>(null);
  const onTick = useEffectEvent(() => {
    const at = serverClock.now();
    const due = buildNotices(data, at, readSettings().slotReminder).filter((n) => n.push);
    const allowed = "Notification" in window && Notification.permission === "granted";
    if (allowed && due.length) {
      const send = markNotices("sent", due.map((n) => n.id));
      for (const n of due) if (send.includes(n.id)) notify(n.title, n.body, { tag: n.id, always: true });
    }
    const { session } = data;
    const next = session && { session: session.id, stage: timerStage(session, at) };
    const before = stage.current;
    stage.current = next;
    if (!session || !next || before?.session !== next.session || pathname === "/today") return;
    const cue = timerCue(session, before.stage, next.stage);
    if (!cue) return;
    ringAlarm();
    notify(cue.title, cue.body);
  });
  const watching = !!data.session || data.slots.length > 0;
  useEffect(() => {
    if (!watching) return;
    onTick();
    return everySecond(() => onTick());
  }, [watching]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const ids = unread.map((n) => n.id);
      setFresh(ids);
      markNotices("read", ids);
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
      {open && (
        <section id={panelId} className="sb-notice-panel" aria-label="Notifications">
          <h2 className="sb-notice-heading">Notifications</h2>
          {notices.length ? (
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
            </ul>
          ) : (
            <p className="sb-notice-empty">All caught up. Slots about to start and revisions due show up here.</p>
          )}
          <PermissionFoot />
        </section>
      )}
      {now !== null && isOnBreak(data.session, now) && <span className="sb-break-marker" hidden />}
    </div>
  );
}

function PermissionFoot() {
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
      <Link href="/settings#alarm" className="st-link">
        Settings
      </Link>
    </div>
  );
}

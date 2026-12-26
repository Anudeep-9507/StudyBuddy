"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { muteBuddy, useBuddyMuted } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";

/**
 * The card Buddy's moments happen on, over everything else: the page underneath waits, the keyboard stays inside, and
 * the page gets it back after. `title` and `text` are the ids of what names and describes it.
 */
export function MomentFrame({
  ref,
  className,
  title,
  text,
  onEscape,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  className?: string;
  title: string;
  text: string;
  onEscape: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => root.current!, []);
  const muted = useBuddyMuted();

  useEffect(() => {
    const app = document.querySelector<HTMLElement>(".sb-app");
    const before = document.activeElement as HTMLElement | null;
    if (app) app.inert = true;
    return () => {
      if (app) app.inert = false;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") return onEscape();
    if (e.key !== "Tab") return;
    // The choices are one stop, as in any group of radio buttons.
    const radio = root.current?.querySelector("input:checked") ?? root.current?.querySelector("input");
    const stops = Array.from(root.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input") ?? []).filter((b) => b.tagName !== "INPUT" || b === radio);
    const i = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  return createPortal(
    <div ref={root} className={cx("sk", className)}>
      <div className="sk-card" role="dialog" aria-modal="true" aria-labelledby={title} aria-describedby={text}>
        <button type="button" className="sb-sound sk-sound" aria-label={muted ? "Turn Buddy\u2019s sounds on" : "Turn Buddy\u2019s sounds off"} onClick={() => muteBuddy(!muted)}>
          <Icon name={muted ? "sound-off" : "sound"} size={16} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

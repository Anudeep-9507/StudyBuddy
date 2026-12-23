"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

/** Phones: the widths where the bottom tab bar shows (studio.css) and forms open as bottom sheets. */
export const PHONE = "(max-width: 767px)";
export const isPhone = () => window.matchMedia(PHONE).matches;

/**
 * Keeps a bottom sheet clear of the on-screen keyboard, which covers the page instead of shrinking it.
 * The covered height goes on the element as --sb-keyboard.
 */
export function useKeyboardInset(el: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    const fit = () => {
      // Pinch zoom shrinks the visual viewport too, but nothing is covered then.
      const covered = view.scale > 1.01 ? 0 : window.innerHeight - view.height - view.offsetTop;
      el.current?.style.setProperty("--sb-keyboard", `${Math.max(0, Math.round(covered))}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [el, on]);
}

/** How far down, or how fast, a sheet has to be pulled before letting go closes it. */
const CLOSE_AT = 96;
const FLICK = 0.5;

/** Pulling a bottom sheet down by its head closes it. The handlers go on the head; `sheet` is what moves. */
export function useSheetDrag(sheet: RefObject<HTMLElement | null>, onClose: () => void) {
  const drag = useRef<{ id: number; y: number; at: number } | null>(null);

  const release = (e: ReactPointerEvent, cancelled: boolean) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    const el = sheet.current;
    const moved = e.clientY - d.y;
    const speed = moved / Math.max(1, e.timeStamp - d.at);
    if (el) {
      el.style.removeProperty("transition");
      el.style.removeProperty("transform");
    }
    if (!cancelled && (moved > CLOSE_AT || (moved > 24 && speed > FLICK))) onClose();
  };

  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse" || !isPhone() || (e.target as Element).closest("button, a, input")) return;
      drag.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id || !sheet.current) return;
      sheet.current.style.setProperty("transition", "none");
      sheet.current.style.setProperty("transform", `translateY(${Math.max(0, e.clientY - d.y)}px)`);
    },
    onPointerUp: (e: ReactPointerEvent) => release(e, false),
    onPointerCancel: (e: ReactPointerEvent) => release(e, true),
  };
}
